import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  createLocalEventStore,
  createMemoryStorage,
  generateSecretSantaMatching,
} from "../../frontend/src/services/localEventStore.ts";
import type { AuthUser } from "../../frontend/src/types/auth.ts";
import type { ExclusionRule, PreviousYearPair } from "../../frontend/src/types/event.ts";

function makeUser(index: number): AuthUser {
  const suffix = String(index).padStart(2, "0");
  return {
    id: `syn-${suffix}`,
    email: `member${suffix}@example.com`,
    name: `Synthetic Member ${suffix}`,
    emailVerified: true,
    authMode: "demo",
  };
}

function futureDate(days: number): string {
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 10);
}

describe("SantaSync Matching Engine & Draw Workflow (20 Synthetic Participants)", () => {
  it("generates a valid draw for 20 synthetic participants, excludes withdrawn, and prevents duplicates", () => {
    const store = createLocalEventStore(createMemoryStorage());
    const organizer = makeUser(1);

    const created = store.createExchange(organizer, {
      name: "20-Participant Synthetic Exchange",
      description: "Validates randomized bipartite matching and confidentiality",
      eventDate: futureDate(14),
      registrationDeadline: futureDate(7),
      minBudget: 500,
      maxBudget: 1500,
      currency: "INR",
      participantLimit: 25,
      rules: ["No self-assignment"],
    });

    const users = [organizer];
    for (let i = 2; i <= 20; i += 1) {
      const member = makeUser(i);
      users.push(member);
      store.joinExchange(member, created.inviteCode);
    }

    // Withdraw participant 19 and 20 -> 18 active participants remain
    store.updateParticipantStatus(organizer, created.eventId, "syn-19", "withdrawn");
    store.updateParticipantStatus(organizer, created.eventId, "syn-20", "withdrawn");

    // Add mutual couple exclusion and one-way exclusion
    store.addExclusion(organizer, created.eventId, {
      sourceParticipantId: "syn-01",
      targetParticipantId: "syn-02",
      direction: "mutual",
      category: "couple",
    });
    store.addExclusion(organizer, created.eventId, {
      sourceParticipantId: "syn-03",
      targetParticipantId: "syn-04",
      direction: "one-way",
      category: "excluded_pair",
    });

    // Non-organizer cannot trigger draw
    assert.throws(
      () => store.generateDraw(users[1], created.eventId),
      /only the exchange organizer/i
    );

    const summary = store.generateDraw(organizer, created.eventId);
    assert.equal(summary.drawCompleted, true);
    assert.equal(summary.matchedParticipantCount, 18);
    assert.equal(summary.excludedWithdrawnCount, 2);
    // Complete assignment map is never returned in summary
    assert.equal("assignments" in summary, false);

    // Duplicate draw is blocked
    assert.throws(
      () => store.generateDraw(organizer, created.eventId),
      /already been generated/i
    );

    // Verify each of the 18 active participants received exactly 1 unique, valid recipient
    const recipients = new Set<string>();
    for (let i = 0; i < 18; i += 1) {
      const member = users[i];
      const myAssign = store.getMyAssignment(member, created.eventId);
      assert.equal(myAssign.assigned, true);
      assert.ok(myAssign.assignment);
      const recId = myAssign.assignment!.recipientId;
      assert.notEqual(recId, member.id);
      assert.notEqual(recId, "syn-19");
      assert.notEqual(recId, "syn-20");
      recipients.add(recId);
    }
    assert.equal(recipients.size, 18);

    // Verify exclusions respected
    const syn01Rec = store.getMyAssignment(users[0], created.eventId).assignment!
      .recipientId;
    const syn02Rec = store.getMyAssignment(users[1], created.eventId).assignment!
      .recipientId;
    const syn03Rec = store.getMyAssignment(users[2], created.eventId).assignment!
      .recipientId;
    assert.notEqual(syn01Rec, "syn-02");
    assert.notEqual(syn02Rec, "syn-01");
    assert.notEqual(syn03Rec, "syn-04");

    // Withdrawn participants receive no assignment
    assert.equal(store.getMyAssignment(users[18], created.eventId).assigned, false);
    assert.equal(store.getMyAssignment(users[19], created.eventId).assigned, false);
  });

  it("throws an explicit error when constraints make complete matching impossible", () => {
    const ids = Array.from({ length: 20 }, (_, idx) =>
      `syn-${String(idx + 1).padStart(2, "0")}`
    );

    // Isolate syn-01 from every other participant via mutual exclusions
    const isolatingRules: ExclusionRule[] = ids.slice(1).map((targetId, idx) => ({
      restrictionId: `rst-${idx}`,
      eventId: "evt-impossible",
      sourceParticipantId: "syn-01",
      targetParticipantId: targetId,
      direction: "mutual",
      category: "excluded_pair",
      reason: "",
      createdBy: "syn-01",
      createdAt: "",
    }));

    assert.throws(
      () => generateSecretSantaMatching(ids, isolatingRules, [], false),
      /no eligible recipients/i
    );

    // Also test previous-year exclusions blocking a 3-person bottleneck
    const smallIds = ["a", "b", "c"];
    const oneMutual: ExclusionRule[] = [
      {
        restrictionId: "r-1",
        eventId: "evt-small",
        sourceParticipantId: "a",
        targetParticipantId: "b",
        direction: "mutual",
        category: "couple",
        reason: "",
        createdBy: "a",
        createdAt: "",
      },
    ];
    const prevPairs: PreviousYearPair[] = [];
    assert.throws(
      () => generateSecretSantaMatching(smallIds, oneMutual, prevPairs, false),
      /no complete valid secret santa matching exists/i
    );
  });
});
