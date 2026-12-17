import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  createLocalEventStore,
  createMemoryStorage,
} from "../../frontend/src/services/localEventStore.ts";
import type { AuthUser } from "../../frontend/src/types/auth.ts";
import {
  clearSeenAssignment,
  hasAssignmentChanged,
  markAssignmentRevealed,
} from "../../frontend/src/utils/revealState.ts";

const ORGANIZER: AuthUser = {
  id: "rev-org-1",
  email: "org@example.com",
  name: "Avery Organizer",
  emailVerified: true,
  authMode: "demo",
};

const BOB: AuthUser = {
  id: "rev-bob-2",
  email: "bob@example.com",
  name: "Bob Member",
  emailVerified: true,
  authMode: "demo",
};

const CAROL: AuthUser = {
  id: "rev-carol-3",
  email: "carol@example.com",
  name: "Carol Member",
  emailVerified: true,
  authMode: "demo",
};

const OUTSIDER: AuthUser = {
  id: "rev-outsider-9",
  email: "outsider@example.com",
  name: "Eve Outsider",
  emailVerified: true,
  authMode: "demo",
};

function futureDate(days: number): string {
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 10);
}

describe("SantaSync Private Secret Santa Reveal", () => {
  it("blocks unauthorized outsiders and handles no-assignment, revealed, and changed-assignment states", () => {
    const store = createLocalEventStore(createMemoryStorage());
    const revealStorage = createMemoryStorage();

    const created = store.createExchange(ORGANIZER, {
      name: "Secret Reveal Swap",
      description: "Testing reveal authorization and state transitions",
      eventDate: futureDate(14),
      registrationDeadline: futureDate(7),
      minBudget: 500,
      maxBudget: 1500,
      currency: "INR",
      participantLimit: 10,
      rules: [],
    });
    const eventId = created.eventId;

    store.joinExchange(BOB, created.inviteCode);
    store.joinExchange(CAROL, created.inviteCode);

    // 1) Non-participant unauthorized access is rejected
    assert.throws(
      () => store.getMyReveal(OUTSIDER, eventId),
      /must be a participant/i
    );

    // 2) Before draw: assigned=false, no recipient or wishlist returned
    const beforeDraw = store.getMyReveal(BOB, eventId);
    assert.equal(beforeDraw.assigned, false);
    assert.equal(beforeDraw.assignment, null);
    assert.equal(beforeDraw.recipientWishlist, null);

    // Seed Carol's wishlist & interests
    store.addWishlistItem(CAROL, eventId, CAROL.id, {
      giftName: "Ceramic Pour-Over Dripper",
      category: "Home & Living",
      estimatedPrice: 1100,
      productLink: "https://example.com/dripper",
    });
    store.updateWishlistPreferences(CAROL, eventId, CAROL.id, {
      hobbies: ["Coffee brewing"],
      interests: ["Ceramics", "Jazz"],
      preferredBrands: ["Hario"],
      dislikes: ["Scented candles"],
    });

    // 3) Assign BOB -> CAROL and ORGANIZER -> BOB (so BOB's giver is ORGANIZER, never exposed to BOB)
    store.seedConfidentialAssignment(eventId, {
      giverId: BOB.id,
      recipientId: CAROL.id,
      recipientName: CAROL.name,
      assignedAt: "2026-12-17T10:00:00.000Z",
    });
    store.seedConfidentialAssignment(eventId, {
      giverId: ORGANIZER.id,
      recipientId: BOB.id,
      recipientName: BOB.name,
      assignedAt: "2026-12-17T10:00:00.000Z",
    });

    const bobReveal = store.getMyReveal(BOB, eventId);
    assert.equal(bobReveal.assigned, true);
    assert.ok(bobReveal.assignment);
    assert.equal(bobReveal.assignment!.recipientId, CAROL.id);
    assert.equal(bobReveal.assignment!.recipientName, CAROL.name);
    // Never exposes Bob's giver or all assignments
    assert.equal("giverId" in bobReveal.assignment!, false);
    assert.equal(bobReveal.event.minBudget, 500);
    assert.equal(bobReveal.event.maxBudget, 1500);
    assert.equal(bobReveal.event.currency, "INR");
    assert.equal(bobReveal.recipientWishlist?.items.length, 1);
    assert.deepEqual(bobReveal.recipientWishlist?.interests, ["Ceramics", "Jazz"]);

    // 4) Changed assignment detection
    const firstVersion = bobReveal.assignment!.assignmentVersion;
    assert.equal(
      hasAssignmentChanged(BOB.id, eventId, firstVersion, revealStorage),
      false
    );
    markAssignmentRevealed(BOB.id, eventId, firstVersion, revealStorage);
    assert.equal(
      hasAssignmentChanged(BOB.id, eventId, firstVersion, revealStorage),
      false
    );

    // Simulate assignment update for Bob -> Organizer
    store.seedConfidentialAssignment(eventId, {
      giverId: BOB.id,
      recipientId: ORGANIZER.id,
      recipientName: ORGANIZER.name,
      assignedAt: "2026-12-17T11:00:00.000Z",
    });
    const updatedReveal = store.getMyReveal(BOB, eventId);
    assert.equal(updatedReveal.assignment?.recipientId, ORGANIZER.id);
    assert.equal(
      hasAssignmentChanged(
        BOB.id,
        eventId,
        updatedReveal.assignment!.assignmentVersion,
        revealStorage
      ),
      true
    );

    clearSeenAssignment(BOB.id, eventId, revealStorage);
    assert.equal(
      hasAssignmentChanged(
        BOB.id,
        eventId,
        updatedReveal.assignment!.assignmentVersion,
        revealStorage
      ),
      false
    );
  });
});
