import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import {
  createLocalEventStore,
  createMemoryStorage,
} from "../../frontend/src/services/localEventStore.ts";
import type { AuthUser } from "../../frontend/src/types/auth.ts";
import { getNextChristmasCountdown } from "../../frontend/src/utils/eventFormatters.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "../..");

function makeMember(id: string, name: string, email: string): AuthUser {
  return {
    id,
    name,
    email,
    emailVerified: true,
    authMode: "demo",
  };
}

function futureDate(days: number): string {
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 10);
}

describe("Part 10 Final Audit: Complete End-to-End Journey & Security", () => {
  it("verifies full Secret Santa journey across creation, joining, wishlists, restrictions, draw, reveal, messaging, delivery, dropout, and organizer stats", () => {
    const store = createLocalEventStore(createMemoryStorage());
    const organizer = makeMember("u-org", "Avery", "avery@example.com");
    const alice = makeMember("u-alice", "Alice", "alice@example.com");
    const bob = makeMember("u-bob", "Bob", "bob@example.com");
    const carol = makeMember("u-carol", "Carol", "carol@example.com");
    const dave = makeMember("u-dave", "Dave", "dave@example.com");
    const outsider = makeMember("u-outsider", "Mallory", "mallory@example.com");

    // 1. Create exchange (INR default) & join
    const created = store.createExchange(organizer, {
      name: "Final Audit Exchange",
      description: "Full journey check",
      eventDate: futureDate(10),
      registrationDeadline: futureDate(5),
      minBudget: 500,
      maxBudget: 1500,
      currency: "INR",
      participantLimit: 6,
      rules: ["Include a holiday card"],
    });
    assert.equal(created.currency, "INR");

    store.joinExchange(alice, created.inviteCode);
    store.joinExchange(bob, created.inviteCode);
    store.joinExchange(carol, created.inviteCode);
    store.joinExchange(dave, created.inviteCode);

    // Duplicate join blocked
    assert.throws(
      () => store.joinExchange(alice, created.inviteCode),
      /already registered/i
    );

    // 2. Wishlists & restrictions
    store.addWishlistItem(alice, created.eventId, alice.id, {
      giftName: "Pour-Over Kettle",
      category: "Home & Living",
      estimatedPrice: 1200,
      productLink: "https://example.com/kettle",
    });
    store.updateWishlistPreferences(alice, created.eventId, alice.id, {
      hobbies: ["Coffee"],
      interests: ["Ceramics"],
      preferredBrands: ["Hario"],
      dislikes: ["Scented candles"],
    });

    store.addExclusion(organizer, created.eventId, {
      sourceParticipantId: alice.id,
      targetParticipantId: bob.id,
      direction: "mutual",
      category: "couple",
    });

    // 3. Draw & confidentiality
    const drawRes = store.generateDraw(organizer, created.eventId);
    assert.equal(drawRes.drawCompleted, true);
    assert.equal(drawRes.matchedParticipantCount, 5);

    // Post-draw participant deletion blocked (must use withdraw/rebalance)
    assert.throws(
      () => store.removeParticipant(organizer, created.eventId, carol.id),
      /mark them as withdrawn/i
    );

    // Outsider & organizer confidentiality checks
    assert.throws(
      () => store.getMyReveal(outsider, created.eventId),
      /must be a participant/i
    );
    assert.throws(
      () => store.getAllAssignmentsForOrganizer(organizer, created.eventId),
      /cannot access confidential assignments/i
    );

    // 4. Reveal, anonymous messaging, delivery tracking & notifications
    const orgReveal = store.getMyReveal(organizer, created.eventId);
    assert.equal(orgReveal.assigned, true);
    assert.ok(orgReveal.assignment?.recipientId);

    const delivery = store.markGiftPurchased(
      organizer,
      created.eventId,
      "shipped"
    );
    assert.equal(delivery.giftDeliveryStatus, "shipped");

    store.sendAnonymousMessage(
      organizer,
      created.eventId,
      "as_giver",
      "Surprise is on the way!"
    );
    const orgRecipientUser = [alice, bob, carol, dave].find(
      (u) => u.id === orgReveal.assignment!.recipientId
    )!;
    const recipientThreads = store.getAnonymousThreads(
      orgRecipientUser,
      created.eventId
    );
    assert.equal(recipientThreads.asRecipient?.messages.length, 1);
    assert.equal(
      JSON.stringify(recipientThreads).includes(organizer.id),
      false
    );

    // 5. Organizer anonymous participation stats
    const orgDetail = store.getExchangeDetail(organizer, created.eventId);
    assert.equal(orgDetail.participationStats?.activeParticipants, 5);
    assert.equal(orgDetail.participationStats?.giftsShippedCount, 1);
    assert.equal(store.getExchangeDetail(alice, created.eventId).participationStats, null);

    // 6. Dropout reassignment preserves valid matching on remaining 4
    const reassign = store.reassignAfterDropout(
      organizer,
      created.eventId,
      carol.id,
      1
    );
    assert.equal(reassign.reassigned, true);
    assert.equal(reassign.drawBlocked, false);

    // Countdown sanity check
    const cd = getNextChristmasCountdown(new Date(2026, 11, 20, 0, 0, 0));
    assert.equal(cd.days, 5);
  });

  it("contains zero hardcoded AWS credentials or real secret keys across source files", () => {
    const scanRoots = ["aws", "backend", "frontend/src", "docs", ".env.example"];
    const secretPatterns = [
      /AKIA[0-9A-Z]{16}/,
      /ASIA[0-9A-Z]{16}/,
      /-----BEGIN (RSA|EC|OPENSSH|PRIVATE) KEY-----/,
      /aws_secret_access_key\s*=\s*["'][^"']{16,}["']/i,
    ];

    const collectFiles = (target: string): string[] => {
      const full = path.join(repoRoot, target);
      if (!fs.existsSync(full)) {
        return [];
      }
      const stat = fs.statSync(full);
      if (stat.isFile()) {
        return [full];
      }
      const out: string[] = [];
      for (const entry of fs.readdirSync(full, { withFileTypes: true })) {
        if (entry.name === "node_modules" || entry.name === "dist" || entry.name === "__pycache__") {
          continue;
        }
        out.push(...collectFiles(path.join(target, entry.name)));
      }
      return out;
    };

    const files = scanRoots.flatMap(collectFiles);
    assert.ok(files.length > 30);

    for (const file of files) {
      const content = fs.readFileSync(file, "utf8");
      for (const pattern of secretPatterns) {
        assert.equal(
          pattern.test(content),
          false,
          `Potential secret detected in ${file}`
        );
      }
    }
  });
});
