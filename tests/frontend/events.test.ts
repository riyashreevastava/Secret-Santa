import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  createLocalEventStore,
  createMemoryStorage,
} from "../../frontend/src/services/localEventStore.ts";
import type { AuthUser } from "../../frontend/src/types/auth.ts";
import {
  formatBudgetRange,
  getCountdownLabel,
} from "../../frontend/src/utils/eventFormatters.ts";

const ORGANIZER: AuthUser = {
  id: "usr-org-1",
  email: "organizer@example.com",
  name: "Avery Chen",
  emailVerified: true,
  authMode: "demo",
};

const PARTICIPANT: AuthUser = {
  id: "usr-part-2",
  email: "guest@example.com",
  name: "Jordan Patel",
  emailVerified: true,
  authMode: "demo",
};

function futureDate(days: number): string {
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 10);
}

describe("SantaSync Event Management & Persistence", () => {
  it("creates an exchange with INR default currency and lists it on dashboard", () => {
    const store = createLocalEventStore(createMemoryStorage());
    const created = store.createExchange(ORGANIZER, {
      name: "Hackathon Secret Santa",
      description: "Festive team gift swap",
      eventDate: futureDate(14),
      registrationDeadline: futureDate(7),
      minBudget: 500,
      maxBudget: 1500,
      currency: "INR",
      participantLimit: 10,
      rules: ["Wrap with a clue"],
    });

    assert.equal(created.currency, "INR");
    assert.equal(created.participantCount, 1);
    assert.match(created.inviteCode, /^[A-Z0-9]{4}-[A-Z0-9]{4}$/);

    const dashboard = store.getDashboard(ORGANIZER);
    assert.ok(dashboard.upcoming.some((e) => e.eventId === created.eventId));
    assert.ok(dashboard.notifications.length > 0);
  });

  it("prevents duplicate registrations and joining closed or full events", () => {
    const store = createLocalEventStore(createMemoryStorage());
    const created = store.createExchange(ORGANIZER, {
      name: "Limited Capacity Swap",
      description: "Small group",
      eventDate: futureDate(12),
      registrationDeadline: futureDate(5),
      minBudget: 500,
      maxBudget: 1200,
      currency: "INR",
      participantLimit: 2,
      rules: [],
    });

    // Organizer cannot join own exchange twice
    assert.throws(
      () => store.joinExchange(ORGANIZER, created.inviteCode),
      /already registered/i
    );

    // Participant joins cleanly
    const joined = store.joinExchange(PARTICIPANT, created.inviteCode);
    assert.equal(joined.participantCount, 2);

    // Duplicate registration by participant is blocked
    assert.throws(
      () => store.joinExchange(PARTICIPANT, created.inviteCode),
      /already registered/i
    );

    // Third user blocked by participant limit
    const thirdUser: AuthUser = {
      id: "usr-part-3",
      email: "third@example.com",
      name: "Riya Sharma",
      emailVerified: true,
      authMode: "demo",
    };
    assert.throws(
      () => store.joinExchange(thirdUser, created.inviteCode),
      /participant limit/i
    );

    // Closed event blocks joining even if limit increases
    store.updateExchange(ORGANIZER, created.eventId, {
      name: created.name,
      description: created.description,
      eventDate: created.eventDate,
      registrationDeadline: created.registrationDeadline,
      minBudget: created.minBudget,
      maxBudget: created.maxBudget,
      currency: created.currency,
      participantLimit: 5,
      rules: created.rules,
      status: "closed",
    });

    const lookup = store.lookupByInviteCode(thirdUser, created.inviteCode);
    assert.equal(lookup.canJoin, false);
    assert.match(lookup.joinBlockedReason || "", /closed/i);

    assert.throws(
      () => store.joinExchange(thirdUser, created.inviteCode),
      /closed/i
    );
  });

  it("supports organizer participant status updates and removal controls", () => {
    const store = createLocalEventStore(createMemoryStorage());
    const created = store.createExchange(ORGANIZER, {
      name: "Organizer Controls Test",
      description: "Testing organizer panel actions",
      eventDate: futureDate(15),
      registrationDeadline: futureDate(6),
      minBudget: 1000,
      maxBudget: 2000,
      currency: "INR",
      participantLimit: 8,
      rules: [],
    });

    store.joinExchange(PARTICIPANT, created.inviteCode);

    const updated = store.updateParticipantStatus(
      ORGANIZER,
      created.eventId,
      PARTICIPANT.id,
      "pending"
    );
    assert.equal(updated.registrationStatus, "pending");

    // Organizer cannot remove themselves
    assert.throws(
      () => store.removeParticipant(ORGANIZER, created.eventId, ORGANIZER.id),
      /organizer cannot be removed/i
    );

    // Non-organizer cannot remove participants
    assert.throws(
      () => store.removeParticipant(PARTICIPANT, created.eventId, PARTICIPANT.id),
      /only the organizer/i
    );

    const removal = store.removeParticipant(
      ORGANIZER,
      created.eventId,
      PARTICIPANT.id
    );
    assert.equal(removal.participantCount, 1);

    const detail = store.getExchangeDetail(ORGANIZER, created.eventId);
    assert.equal(detail.participants.length, 1);
  });

  it("formats INR budgets and computes countdown labels accurately", () => {
    const formatted = formatBudgetRange(500, 1500, "INR");
    assert.ok(formatted.includes("₹"));
    assert.ok(formatted.includes("500"));

    const now = new Date("2026-12-17T10:00:00Z");
    const future = getCountdownLabel("2026-12-20T10:00:00Z", now);
    assert.equal(future.isPast, false);
    assert.equal(future.daysRemaining, 3);

    const past = getCountdownLabel("2026-12-10T10:00:00Z", now);
    assert.equal(past.isPast, true);
    assert.equal(past.label, "Ended");
  });
});
