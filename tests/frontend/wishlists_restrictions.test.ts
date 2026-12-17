import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  createLocalEventStore,
  createMemoryStorage,
} from "../../frontend/src/services/localEventStore.ts";
import type { AuthUser } from "../../frontend/src/types/auth.ts";

const ORGANIZER: AuthUser = {
  id: "usr-org-1",
  email: "organizer@example.com",
  name: "Avery Chen",
  emailVerified: true,
  authMode: "demo",
};

const BOB: AuthUser = {
  id: "usr-bob-2",
  email: "bob@example.com",
  name: "Bob Verma",
  emailVerified: true,
  authMode: "demo",
};

const CAROL: AuthUser = {
  id: "usr-carol-3",
  email: "carol@example.com",
  name: "Carol Nair",
  emailVerified: true,
  authMode: "demo",
};

function futureDate(days: number): string {
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 10);
}

function setupThreeMemberExchange() {
  const store = createLocalEventStore(createMemoryStorage());
  const created = store.createExchange(ORGANIZER, {
    name: "Private Wishlist & Rules Swap",
    description: "Testing wishlist privacy and exclusions",
    eventDate: futureDate(14),
    registrationDeadline: futureDate(7),
    minBudget: 500,
    maxBudget: 1500,
    currency: "INR",
    participantLimit: 10,
    rules: [],
  });
  store.joinExchange(BOB, created.inviteCode);
  store.joinExchange(CAROL, created.inviteCode);
  return { store, eventId: created.eventId };
}

describe("SantaSync Private Wishlists & Authorization", () => {
  it("supports add/edit/delete of wishlist items and preference fields", () => {
    const { store, eventId } = setupThreeMemberExchange();

    const added = store.addWishlistItem(CAROL, eventId, CAROL.id, {
      giftName: "Ceramic Matcha Set",
      category: "Home & Living",
      estimatedPrice: 1200,
      productLink: "https://example.com/matcha",
    });
    assert.equal(added.items.length, 1);
    const itemId = added.items[0].itemId;

    const updated = store.updateWishlistItem(CAROL, eventId, CAROL.id, itemId, {
      giftName: "Artisan Matcha Whisk Set",
      category: "Home & Living",
      estimatedPrice: 1450,
      productLink: "https://example.com/matcha-artisan",
    });
    assert.equal(updated.items[0].giftName, "Artisan Matcha Whisk Set");
    assert.equal(updated.items[0].estimatedPrice, 1450);

    const prefs = store.updateWishlistPreferences(CAROL, eventId, CAROL.id, {
      hobbies: ["Matcha brewing", "Watercolor"],
      interests: ["Minimalist ceramics"],
      preferredBrands: ["Muji"],
      dislikes: ["Strong cologne"],
    });
    assert.deepEqual(prefs.hobbies, ["Matcha brewing", "Watercolor"]);
    assert.deepEqual(prefs.preferredBrands, ["Muji"]);
    assert.deepEqual(prefs.dislikes, ["Strong cologne"]);

    assert.throws(
      () =>
        store.addWishlistItem(CAROL, eventId, CAROL.id, {
          giftName: "Bad Link Gift",
          category: "Other",
          estimatedPrice: 300,
          productLink: "javascript:alert(1)",
        }),
      /http:\/\/ or https:\/\//i
    );

    const afterDelete = store.deleteWishlistItem(
      CAROL,
      eventId,
      CAROL.id,
      itemId
    );
    assert.equal(afterDelete.items.length, 0);
  });

  it("restricts wishlist access to owner and assigned giver, blocking organizers", () => {
    const { store, eventId } = setupThreeMemberExchange();

    // Confidential assignment: BOB is assigned to CAROL; ORGANIZER is assigned to BOB.
    store.seedConfidentialAssignment(eventId, {
      giverId: BOB.id,
      recipientId: CAROL.id,
      recipientName: CAROL.name,
      assignedAt: new Date().toISOString(),
    });
    store.seedConfidentialAssignment(eventId, {
      giverId: ORGANIZER.id,
      recipientId: BOB.id,
      recipientName: BOB.name,
      assignedAt: new Date().toISOString(),
    });

    store.addWishlistItem(CAROL, eventId, CAROL.id, {
      giftName: "Dot-Grid Journal",
      category: "Books & Media",
      estimatedPrice: 650,
      productLink: "",
    });

    // Owner (Carol) can read own wishlist
    assert.equal(store.getWishlist(CAROL, eventId, CAROL.id).items.length, 1);

    // Assigned giver (Bob) can read Carol's wishlist, but cannot modify it
    assert.equal(store.getWishlist(BOB, eventId, CAROL.id).items.length, 1);
    assert.throws(
      () =>
        store.addWishlistItem(BOB, eventId, CAROL.id, {
          giftName: "Unauthorized Item",
          category: "Other",
          estimatedPrice: 100,
          productLink: "",
        }),
      /only the wishlist owner/i
    );

    // Organizer is NOT assigned to Carol and CANNOT read Carol's wishlist
    assert.throws(
      () => store.getWishlist(ORGANIZER, eventId, CAROL.id),
      /forbidden/i
    );

    // Organizer CANNOT access confidential assignments list
    assert.throws(
      () => store.getAllAssignmentsForOrganizer(ORGANIZER, eventId),
      /cannot access confidential assignments/i
    );
  });
});

describe("SantaSync Matching Restrictions & Validation", () => {
  it("enforces mandatory no-self-assignment, one-way/mutual exclusions, and feasibility", () => {
    const { store, eventId } = setupThreeMemberExchange();

    // Non-organizer cannot add restrictions
    assert.throws(
      () =>
        store.addExclusion(BOB, eventId, {
          sourceParticipantId: BOB.id,
          targetParticipantId: CAROL.id,
          direction: "mutual",
          category: "couple",
        }),
      /only the organizer/i
    );

    // Self-assignment cannot be disabled or added as manual exclusion
    assert.throws(
      () =>
        store.updateRestrictionSettings(ORGANIZER, eventId, {
          noSelfAssignment: false,
          excludePreviousYear: false,
          previousYearPairs: [],
        }),
      /mandatory/i
    );

    assert.throws(
      () =>
        store.addExclusion(ORGANIZER, eventId, {
          sourceParticipantId: ORGANIZER.id,
          targetParticipantId: ORGANIZER.id,
          direction: "one-way",
          category: "excluded_pair",
        }),
      /self-assignment/i
    );

    // Mutual couple exclusion in 3-person group makes matching infeasible
    const afterCouple = store.addExclusion(ORGANIZER, eventId, {
      sourceParticipantId: ORGANIZER.id,
      targetParticipantId: BOB.id,
      direction: "mutual",
      category: "couple",
      reason: "Married couple",
    });
    assert.equal(afterCouple.exclusions.length, 1);
    assert.equal(afterCouple.feasibility.feasible, false);

    // Overlapping exclusion is blocked
    assert.throws(
      () =>
        store.addExclusion(ORGANIZER, eventId, {
          sourceParticipantId: BOB.id,
          targetParticipantId: ORGANIZER.id,
          direction: "one-way",
          category: "family",
        }),
      /already covers/i
    );

    // Replace with one-way exclusion + optional previous-year exclusion that stays feasible
    // Cycle: ORGANIZER -> CAROL -> BOB -> ORGANIZER
    store.removeExclusion(
      ORGANIZER,
      eventId,
      afterCouple.exclusions[0].restrictionId
    );
    const withOneWay = store.addExclusion(ORGANIZER, eventId, {
      sourceParticipantId: ORGANIZER.id,
      targetParticipantId: BOB.id,
      direction: "one-way",
      category: "family",
    });
    assert.equal(withOneWay.feasibility.feasible, true);

    // Enabling previous-year exclusion for CAROL -> BOB breaks the only remaining valid cycle
    const withPrevYear = store.updateRestrictionSettings(ORGANIZER, eventId, {
      noSelfAssignment: true,
      excludePreviousYear: true,
      previousYearPairs: [{ giverId: CAROL.id, recipientId: BOB.id }],
    });
    assert.equal(withPrevYear.excludePreviousYear, true);
    assert.equal(withPrevYear.feasibility.feasible, false);
  });
});
