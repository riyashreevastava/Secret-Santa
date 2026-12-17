import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  createLocalEventStore,
  createMemoryStorage,
  rebalanceMatchingAfterDropout,
} from "../../frontend/src/services/localEventStore.ts";
import type { AuthUser } from "../../frontend/src/types/auth.ts";

function makeUser(index: number): AuthUser {
  const suffix = String(index).padStart(2, "0");
  return {
    id: `drop-${suffix}`,
    email: `drop${suffix}@example.com`,
    name: `Drop Member ${suffix}`,
    emailVerified: true,
    authMode: "demo",
  };
}

function futureDate(days: number): string {
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 10);
}

describe("SantaSync Smart Dropout Reassignment", () => {
  it("performs direct reassignment, minimizes changes, and notifies only affected participants", () => {
    const store = createLocalEventStore(createMemoryStorage());
    const users = [1, 2, 3, 4, 5].map(makeUser);
    const organizer = users[0];

    const created = store.createExchange(organizer, {
      name: "Direct Dropout Swap",
      description: "Testing direct reassignment",
      eventDate: futureDate(14),
      registrationDeadline: futureDate(7),
      minBudget: 500,
      maxBudget: 1500,
      currency: "INR",
      participantLimit: 10,
      rules: [],
    });
    const eventId = created.eventId;

    for (let i = 1; i < users.length; i += 1) {
      store.joinExchange(users[i], created.inviteCode);
    }

    // Generate draw, then overwrite assignments with deterministic ring 01->02->03->04->05->01
    store.generateDraw(organizer, eventId);
    for (let i = 0; i < 5; i += 1) {
      const giver = users[i];
      const recipient = users[(i + 1) % 5];
      store.seedConfidentialAssignment(eventId, {
        giverId: giver.id,
        recipientId: recipient.id,
        recipientName: recipient.name,
        assignedAt: "2026-12-17T10:00:00.000Z",
      });
    }

    // Member 03 drops out -> Member 02 should directly get Member 04; all others unchanged!
    const res = store.reassignAfterDropout(organizer, eventId, users[2].id, 1);
    assert.equal(res.reassigned, true);
    assert.equal(res.drawBlocked, false);
    assert.equal(res.assignmentVersion, 2);
    assert.equal(res.stats.strategy, "direct");
    assert.equal(res.stats.unchangedAssignmentsCount, 3);
    assert.equal(res.stats.changedAssignmentsCount, 1);
    assert.equal(res.stats.assignmentPreservationPercent, 75);
    assert.equal(res.stats.notifiedParticipantsCount, 1);

    // Only Member 02 received a reassignment notification
    const notif02 = store
      .getDashboard(users[1])
      .notifications.filter((n) => n.type === "reassignment");
    const notif01 = store
      .getDashboard(users[0])
      .notifications.filter((n) => n.type === "reassignment");
    const notif04 = store
      .getDashboard(users[3])
      .notifications.filter((n) => n.type === "reassignment");
    assert.equal(notif02.length, 1);
    assert.equal(notif01.length, 0);
    assert.equal(notif04.length, 0);
  });

  it("uses min-cost bipartite matching for restricted pairs, preserves purchased gifts, and enforces version checks", () => {
    const store = createLocalEventStore(createMemoryStorage());
    const users = [1, 2, 3, 4, 5].map(makeUser);
    const organizer = users[0];

    const created = store.createExchange(organizer, {
      name: "Min-Cost Purchased Swap",
      description: "Testing min-cost fallback + purchased gift protection",
      eventDate: futureDate(14),
      registrationDeadline: futureDate(7),
      minBudget: 500,
      maxBudget: 1500,
      currency: "INR",
      participantLimit: 10,
      rules: [],
    });
    const eventId = created.eventId;
    for (let i = 1; i < users.length; i += 1) {
      store.joinExchange(users[i], created.inviteCode);
    }

    store.generateDraw(organizer, eventId);
    // 2-cycle (01 <-> 02) + 3-cycle (03 -> 04 -> 05 -> 03)
    const pairs: [number, number][] = [
      [0, 1],
      [1, 0],
      [2, 3],
      [3, 4],
      [4, 2],
    ];
    for (const [gIdx, rIdx] of pairs) {
      store.seedConfidentialAssignment(eventId, {
        giverId: users[gIdx].id,
        recipientId: users[rIdx].id,
        recipientName: users[rIdx].name,
        assignedAt: "2026-12-17T10:00:00.000Z",
      });
    }

    // Member 04 marks gift purchased for Member 05
    store.markGiftPurchased(users[3], eventId, true);

    // Concurrent stale version fails without mutating assignments
    assert.throws(
      () => store.reassignAfterDropout(organizer, eventId, users[1].id, 999),
      /version mismatch/i
    );

    // Member 02 drops out -> direct reassignment would make 01->01 (invalid) -> min-cost matching runs
    // Member 04's purchased gift for Member 05 is preserved!
    const res = store.reassignAfterDropout(organizer, eventId, users[1].id, 1);
    assert.equal(res.reassigned, true);
    assert.equal(res.stats.strategy, "min_cost_matching");
    assert.equal(res.stats.purchasedGiftsPreservedCount, 1);
    assert.equal(res.stats.purchasedGiftsChangedCount, 0);

    const u4Reveal = store.getMyReveal(users[3], eventId);
    assert.equal(u4Reveal.assignment?.recipientId, users[4].id);

    // Direct unit check on pure rebalanceMatchingAfterDropout with restricted pairs
    const directRes = rebalanceMatchingAfterDropout(
      ["a", "c", "d", "e"],
      new Map([
        ["a", "b"],
        ["b", "c"],
        ["c", "d"],
        ["d", "e"],
        ["e", "a"],
      ]),
      new Set(["d"]),
      [
        {
          restrictionId: "r1",
          eventId,
          sourceParticipantId: "a",
          targetParticipantId: "c",
          direction: "one-way",
          category: "couple",
          reason: "",
          createdBy: "a",
          createdAt: "",
        },
      ],
      [],
      false
    );
    assert.equal(directRes.strategy, "min_cost_matching");
    assert.notEqual(directRes.assignments.get("a"), "c");
    assert.equal(directRes.assignments.get("d"), "e");
  });

  it("preserves stored draw, blocks active use, and recovers on organizer intervention when impossible", () => {
    const store = createLocalEventStore(createMemoryStorage());
    const users = [1, 2, 3, 4].map(makeUser);
    const organizer = users[0];

    const created = store.createExchange(organizer, {
      name: "Impossible Reassignment Swap",
      description: "Testing draw preservation & organizer intervention",
      eventDate: futureDate(14),
      registrationDeadline: futureDate(7),
      minBudget: 500,
      maxBudget: 1500,
      currency: "INR",
      participantLimit: 10,
      rules: [],
    });
    const eventId = created.eventId;
    for (let i = 1; i < users.length; i += 1) {
      store.joinExchange(users[i], created.inviteCode);
    }

    store.generateDraw(organizer, eventId);
    // Ring 01 -> 02 -> 03 -> 04 -> 01
    for (let i = 0; i < 4; i += 1) {
      store.seedConfidentialAssignment(eventId, {
        giverId: users[i].id,
        recipientId: users[(i + 1) % 4].id,
        recipientName: users[(i + 1) % 4].name,
        assignedAt: "2026-12-17T10:00:00.000Z",
      });
    }

    // Add mutual couple restriction 01 <-> 02
    const rst = store.addExclusion(organizer, eventId, {
      sourceParticipantId: users[0].id,
      targetParticipantId: users[1].id,
      direction: "mutual",
      category: "couple",
    });
    const coupleRuleId = rst.exclusions[0].restrictionId;

    // Member 04 drops out -> remaining 3 with 01 <-> 02 mutual blocked has NO valid matching
    const blocked = store.reassignAfterDropout(organizer, eventId, users[3].id, 1);
    assert.equal(blocked.reassigned, false);
    assert.equal(blocked.drawBlocked, true);
    assert.equal(blocked.drawPreserved, true);
    assert.equal(blocked.interventionRequired, true);

    // Active use is blocked
    const blockedReveal = store.getMyReveal(users[0], eventId);
    assert.equal(blockedReveal.drawBlocked, true);
    assert.equal(blockedReveal.assigned, false);
    assert.throws(
      () => store.getWishlist(users[0], eventId, users[1].id),
      /paused pending organizer intervention/i
    );

    // Organizer intervenes (removes blocking rule) and retries reassignment -> recovers cleanly!
    store.removeExclusion(organizer, eventId, coupleRuleId);
    const recovered = store.reassignAfterDropout(organizer, eventId, undefined, 2);
    assert.equal(recovered.reassigned, true);
    assert.equal(recovered.drawBlocked, false);

    // Stored draw was preserved until recovery and now active reveal is unblocked
    const activeReveal = store.getMyReveal(users[0], eventId);
    assert.equal(activeReveal.drawBlocked, false);
    assert.equal(activeReveal.assigned, true);
  });
});
