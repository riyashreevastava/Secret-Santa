import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { getNextChristmasCountdown } from "../../frontend/src/utils/eventFormatters.ts";
import {
  createLocalEventStore,
  createMemoryStorage,
} from "../../frontend/src/services/localEventStore.ts";
import type { AuthUser } from "../../frontend/src/types/auth.ts";

function makeUser(index: number): AuthUser {
  const suffix = String(index).padStart(2, "0");
  return {
    id: `enh-${suffix}`,
    email: `enh${suffix}@example.com`,
    name: `Enh Member ${suffix}`,
    emailVerified: true,
    authMode: "demo",
  };
}

function futureDate(days: number): string {
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 10);
}

describe("SantaSync Enhancement Features", () => {
  it("supports anonymous bidirectional messaging without leaking Secret Santa identity", () => {
    const store = createLocalEventStore(createMemoryStorage());
    const [org, bob, carol] = [makeUser(1), makeUser(2), makeUser(3)];

    const created = store.createExchange(org, {
      name: "Anonymous Chat Swap",
      description: "Testing messaging privacy",
      eventDate: futureDate(14),
      registrationDeadline: futureDate(7),
      minBudget: 500,
      maxBudget: 1500,
      currency: "INR",
      participantLimit: 10,
      rules: [],
    });
    const eventId = created.eventId;
    store.joinExchange(bob, created.inviteCode);
    store.joinExchange(carol, created.inviteCode);

    // Ring: org -> bob -> carol -> org
    store.seedConfidentialAssignment(eventId, {
      giverId: org.id,
      recipientId: bob.id,
      recipientName: bob.name,
      assignedAt: "2026-12-17T10:00:00.000Z",
    });
    store.seedConfidentialAssignment(eventId, {
      giverId: bob.id,
      recipientId: carol.id,
      recipientName: carol.name,
      assignedAt: "2026-12-17T10:00:00.000Z",
    });
    store.seedConfidentialAssignment(eventId, {
      giverId: carol.id,
      recipientId: org.id,
      recipientName: org.name,
      assignedAt: "2026-12-17T10:00:00.000Z",
    });

    // Bob messages Carol as her Secret Santa
    store.sendAnonymousMessage(
      bob,
      eventId,
      "as_giver",
      "What tea flavor do you enjoy?"
    );

    const carolThreads = store.getAnonymousThreads(carol, eventId);
    assert.equal(
      carolThreads.asRecipient?.otherPartyLabel,
      "Your Secret Santa (Anonymous)"
    );
    assert.equal(carolThreads.asRecipient?.messages.length, 1);
    assert.equal(
      carolThreads.asRecipient?.messages[0].senderAlias,
      "Your Secret Santa"
    );
    assert.equal(JSON.stringify(carolThreads).includes(bob.id), false);
    assert.equal(JSON.stringify(carolThreads).includes(bob.name), false);

    // Carol replies anonymously back to her Secret Santa
    store.sendAnonymousMessage(carol, eventId, "as_recipient", "Matcha or oolong!");
    const bobThreads = store.getAnonymousThreads(bob, eventId);
    assert.equal(bobThreads.asGiver?.messages.length, 2);
    assert.equal(
      bobThreads.asGiver?.messages[1].body,
      "Matcha or oolong!"
    );

    // Both receive anonymous in-app notifications
    const carolMsgNotifs = store
      .getDashboard(carol)
      .notifications.filter((n) => n.type === "message");
    const bobMsgNotifs = store
      .getDashboard(bob)
      .notifications.filter((n) => n.type === "message");
    assert.equal(carolMsgNotifs.length, 1);
    assert.equal(bobMsgNotifs.length, 1);
  });

  it("tracks gift purchase & delivery statuses and reports anonymous organizer participation stats", () => {
    const store = createLocalEventStore(createMemoryStorage());
    const [org, bob, carol] = [makeUser(1), makeUser(2), makeUser(3)];

    const created = store.createExchange(org, {
      name: "Delivery & Stats Swap",
      description: "Testing delivery tracking and organizer stats",
      eventDate: futureDate(14),
      registrationDeadline: futureDate(7),
      minBudget: 500,
      maxBudget: 1500,
      currency: "INR",
      participantLimit: 10,
      rules: [],
    });
    const eventId = created.eventId;
    store.joinExchange(bob, created.inviteCode);
    store.joinExchange(carol, created.inviteCode);

    store.addWishlistItem(carol, eventId, carol.id, {
      giftName: "Wool Scarf",
      category: "Fashion & Accessories",
      estimatedPrice: 900,
      productLink: "",
    });

    store.seedConfidentialAssignment(eventId, {
      giverId: org.id,
      recipientId: bob.id,
      recipientName: bob.name,
      assignedAt: "2026-12-17T10:00:00.000Z",
    });
    store.seedConfidentialAssignment(eventId, {
      giverId: bob.id,
      recipientId: carol.id,
      recipientName: carol.name,
      assignedAt: "2026-12-17T10:00:00.000Z",
    });
    store.seedConfidentialAssignment(eventId, {
      giverId: carol.id,
      recipientId: org.id,
      recipientName: org.name,
      assignedAt: "2026-12-17T10:00:00.000Z",
    });

    const updatedStatus = store.markGiftPurchased(bob, eventId, "delivered");
    assert.equal(updatedStatus.giftPurchased, true);
    assert.equal(updatedStatus.giftDeliveryStatus, "delivered");

    const carolReveal = store.getMyReveal(carol, eventId);
    assert.equal(carolReveal.incomingGiftStatus, "delivered");

    const orgDetail = store.getExchangeDetail(org, eventId);
    assert.ok(orgDetail.participationStats);
    assert.equal(orgDetail.participationStats?.activeParticipants, 3);
    assert.equal(orgDetail.participationStats?.wishlistCompletedCount, 1);
    assert.equal(orgDetail.participationStats?.giftsPurchasedCount, 1);
    assert.equal(orgDetail.participationStats?.giftsShippedCount, 1);
    assert.equal(orgDetail.participationStats?.giftsDeliveredCount, 1);

    const bobDetail = store.getExchangeDetail(bob, eventId);
    assert.equal(bobDetail.participationStats, null);
  });

  it("computes Christmas countdown timer values accurately", () => {
    const dec17 = new Date(2026, 11, 17, 12, 0, 0);
    const countdown = getNextChristmasCountdown(dec17);
    assert.equal(countdown.isChristmasDay, false);
    assert.equal(countdown.days, 7);
    assert.equal(countdown.hours, 12);

    const dec25 = new Date(2026, 11, 25, 9, 30, 0);
    const christmasDay = getNextChristmasCountdown(dec25);
    assert.equal(christmasDay.isChristmasDay, true);
  });
});
