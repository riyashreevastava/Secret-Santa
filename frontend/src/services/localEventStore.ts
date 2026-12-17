import type { AuthUser } from "../types/auth.ts";
import type {
  AddExclusionInput,
  ConfidentialAssignment,
  CreateExchangeInput,
  CurrencyCode,
  DashboardSummary,
  EventStatus,
  ExchangeDetail,
  ExchangeEvent,
  ExchangeParticipant,
  ExchangeRestrictions,
  ExclusionRule,
  GenerateDrawResponse,
  InviteLookupResult,
  MyAssignmentResponse,
  MyAssignmentRevealResponse,
  PreviousYearPair,
  PrivateWishlist,
  RegistrationStatus,
  RestrictionCategory,
  RestrictionDirection,
  RestrictionFeasibility,
  UpdateExchangeInput,
  UpdateRestrictionSettingsInput,
  WishlistCategory,
  WishlistItem,
  WishlistItemInput,
  WishlistPreferencesInput,
} from "../types/event.ts";
import { buildDashboardSummary } from "../utils/eventFormatters.ts";

interface RestrictionConfigRecord {
  eventId: string;
  noSelfAssignment: true;
  excludePreviousYear: boolean;
  previousYearPairs: PreviousYearPair[];
}

interface LocalStoreState {
  events: ExchangeEvent[];
  participants: ExchangeParticipant[];
  wishlists: PrivateWishlist[];
  assignments: ConfidentialAssignment[];
  exclusions: ExclusionRule[];
  restrictionSettings: RestrictionConfigRecord[];
}

export interface StorageAdapter {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

const LOCAL_EVENTS_KEY = "santasync_demo_events_v1";
const VALID_CURRENCIES: CurrencyCode[] = ["INR", "USD", "EUR", "GBP"];
const VALID_STATUSES: EventStatus[] = ["upcoming", "active", "closed", "completed"];
const VALID_WISHLIST_CATEGORIES: WishlistCategory[] = [
  "Electronics",
  "Books & Media",
  "Fashion & Accessories",
  "Home & Living",
  "Hobbies & Crafts",
  "Food & Beverages",
  "Experiences",
  "Other",
];
const VALID_RESTRICTION_CATEGORIES: RestrictionCategory[] = [
  "excluded_pair",
  "couple",
  "family",
  "previous_year",
];
const VALID_DIRECTIONS: RestrictionDirection[] = ["one-way", "mutual"];
const INVITE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export function createMemoryStorage(): StorageAdapter {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
  };
}

const defaultMemory = createMemoryStorage();
export const defaultStorage: StorageAdapter = {
  getItem(key) {
    if (typeof localStorage !== "undefined") {
      return localStorage.getItem(key);
    }
    return defaultMemory.getItem(key);
  },
  setItem(key, value) {
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(key, value);
      return;
    }
    defaultMemory.setItem(key, value);
  },
};

function offsetDaysIso(daysFromNow: number): string {
  const d = new Date(Date.now() + daysFromNow * 24 * 60 * 60 * 1000);
  return d.toISOString().slice(0, 10);
}

function buildSeedState(user?: AuthUser | null): LocalStoreState {
  const ownerId = user?.id || "demo-usr-001";
  const ownerName = user?.name || "Avery Chen (Demo)";
  const ownerEmail = user?.email || "demo@santasync.local";
  const nowIso = new Date().toISOString();

  const events: ExchangeEvent[] = [
    {
      eventId: "evt-winter-2026",
      name: "AWS Winter Hackathon Secret Santa",
      description:
        "Holiday gift exchange for hackathon builders and mentors. Wrap gifts with a clue note!",
      eventDate: offsetDaysIso(10),
      registrationDeadline: offsetDaysIso(4),
      minBudget: 500,
      maxBudget: 1500,
      currency: "INR",
      participantLimit: 15,
      participantCount: 3,
      rules: [
        "Keep gifts within the INR budget range",
        "No perishable food items",
        "Include a handwritten clue card",
      ],
      inviteCode: "SNOW-2026",
      status: "active",
      organizerId: ownerId,
      organizerName: ownerName,
      drawCompleted: true,
      drawCompletedAt: nowIso,
      matchedParticipantCount: 3,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      eventId: "evt-team-ready",
      name: "Cloud Builders Secret Santa",
      description:
        "Ready-to-draw organizer exchange with active participants and a withdrawn member.",
      eventDate: offsetDaysIso(12),
      registrationDeadline: offsetDaysIso(3),
      minBudget: 500,
      maxBudget: 2000,
      currency: "INR",
      participantLimit: 12,
      participantCount: 5,
      rules: [
        "No self-assignment",
        "Withdrawn members are excluded from the draw",
      ],
      inviteCode: "TEAM-2026",
      status: "upcoming",
      organizerId: ownerId,
      organizerName: ownerName,
      drawCompleted: false,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      eventId: "evt-eng-upcoming",
      name: "Engineering Team Holiday Swap",
      description:
        "Open registration for the engineering and product team year-end gift exchange.",
      eventDate: offsetDaysIso(18),
      registrationDeadline: offsetDaysIso(6),
      minBudget: 1000,
      maxBudget: 2500,
      currency: "INR",
      participantLimit: 20,
      participantCount: 2,
      rules: [
        "Respect wishlist preferences",
        "Deliver before the team winter meetup",
      ],
      inviteCode: "GIFT-2026",
      status: "upcoming",
      organizerId: "demo-org-002",
      organizerName: "Jordan Patel",
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      eventId: "evt-closed-demo",
      name: "Design Studio Closed Exchange",
      description:
        "Sample closed exchange used to verify closed-registration protection.",
      eventDate: offsetDaysIso(8),
      registrationDeadline: offsetDaysIso(2),
      minBudget: 750,
      maxBudget: 2000,
      currency: "INR",
      participantLimit: 10,
      participantCount: 4,
      rules: ["Registration closed after pairings finalized"],
      inviteCode: "LOCK-2026",
      status: "closed",
      organizerId: "demo-org-003",
      organizerName: "Meera Nair",
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      eventId: "evt-past-2025",
      name: "Diwali Festive Office Swap",
      description: "Completed office gift exchange archived on your dashboard.",
      eventDate: offsetDaysIso(-20),
      registrationDeadline: offsetDaysIso(-28),
      minBudget: 500,
      maxBudget: 1000,
      currency: "INR",
      participantLimit: 12,
      participantCount: 2,
      rules: ["Completed exchange"],
      inviteCode: "PAST-2025",
      status: "completed",
      organizerId: ownerId,
      organizerName: ownerName,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
  ];

  const participants: ExchangeParticipant[] = [
    {
      participantId: ownerId,
      eventId: "evt-winter-2026",
      displayName: ownerName,
      email: ownerEmail,
      role: "organizer",
      registrationStatus: "confirmed",
      joinedAt: nowIso,
    },
    {
      participantId: "demo-usr-002",
      eventId: "evt-winter-2026",
      displayName: "Jordan Patel",
      email: "jordan@example.com",
      role: "participant",
      registrationStatus: "confirmed",
      joinedAt: nowIso,
    },
    {
      participantId: "demo-usr-003",
      eventId: "evt-winter-2026",
      displayName: "Riya Sharma",
      email: "riya@example.com",
      role: "participant",
      registrationStatus: "pending",
      joinedAt: nowIso,
    },
    {
      participantId: "demo-org-002",
      eventId: "evt-eng-upcoming",
      displayName: "Jordan Patel",
      email: "jordan@example.com",
      role: "organizer",
      registrationStatus: "confirmed",
      joinedAt: nowIso,
    },
    {
      participantId: "demo-usr-004",
      eventId: "evt-eng-upcoming",
      displayName: "Kabir Verma",
      email: "kabir@example.com",
      role: "participant",
      registrationStatus: "confirmed",
      joinedAt: nowIso,
    },
    {
      participantId: "demo-org-003",
      eventId: "evt-closed-demo",
      displayName: "Meera Nair",
      email: "meera@example.com",
      role: "organizer",
      registrationStatus: "confirmed",
      joinedAt: nowIso,
    },
    {
      participantId: ownerId,
      eventId: "evt-past-2025",
      displayName: ownerName,
      email: ownerEmail,
      role: "organizer",
      registrationStatus: "confirmed",
      joinedAt: nowIso,
    },
    {
      participantId: ownerId,
      eventId: "evt-team-ready",
      displayName: ownerName,
      email: ownerEmail,
      role: "organizer",
      registrationStatus: "confirmed",
      joinedAt: nowIso,
    },
    {
      participantId: "demo-usr-002",
      eventId: "evt-team-ready",
      displayName: "Jordan Patel",
      email: "jordan@example.com",
      role: "participant",
      registrationStatus: "confirmed",
      joinedAt: nowIso,
    },
    {
      participantId: "demo-usr-003",
      eventId: "evt-team-ready",
      displayName: "Riya Sharma",
      email: "riya@example.com",
      role: "participant",
      registrationStatus: "confirmed",
      joinedAt: nowIso,
    },
    {
      participantId: "demo-usr-004",
      eventId: "evt-team-ready",
      displayName: "Kabir Verma",
      email: "kabir@example.com",
      role: "participant",
      registrationStatus: "confirmed",
      joinedAt: nowIso,
    },
    {
      participantId: "demo-usr-005",
      eventId: "evt-team-ready",
      displayName: "Neha Kulkarni",
      email: "neha@example.com",
      role: "participant",
      registrationStatus: "withdrawn",
      joinedAt: nowIso,
    },
    {
      participantId: "demo-usr-002",
      eventId: "evt-past-2025",
      displayName: "Jordan Patel",
      email: "jordan@example.com",
      role: "participant",
      registrationStatus: "confirmed",
      joinedAt: nowIso,
    },
  ];

  const wishlists: PrivateWishlist[] = [
    {
      eventId: "evt-winter-2026",
      ownerId,
      hobbies: ["Pour-over coffee", "Sketching"],
      interests: ["Cloud architecture", "Board games"],
      preferredBrands: ["Blue Tokai", "Muji"],
      dislikes: ["Strong perfumes", "Plastic trinkets"],
      items: [
        {
          itemId: "witem-seed-1",
          giftName: "Single-Origin Pour-Over Coffee Sampler",
          category: "Food & Beverages",
          estimatedPrice: 950,
          productLink: "https://example.com/coffee-sampler",
          createdAt: nowIso,
          updatedAt: nowIso,
        },
        {
          itemId: "witem-seed-2",
          giftName: "Dot-Grid Hardcover Notebook",
          category: "Hobbies & Crafts",
          estimatedPrice: 650,
          productLink: "",
          createdAt: nowIso,
          updatedAt: nowIso,
        },
      ],
      updatedAt: nowIso,
    },
    {
      eventId: "evt-winter-2026",
      ownerId: "demo-usr-002",
      hobbies: ["Specialty tea", "Reading sci-fi"],
      interests: ["Mechanical keyboards", "Minimalist desk gear"],
      preferredBrands: ["Vahdam", "Keychron"],
      dislikes: ["Scented candles", "Loud novelty mugs"],
      items: [
        {
          itemId: "witem-seed-3",
          giftName: "Ceramic Matcha Whisk & Bowl Set",
          category: "Home & Living",
          estimatedPrice: 1200,
          productLink: "https://example.com/matcha-set",
          createdAt: nowIso,
          updatedAt: nowIso,
        },
        {
          itemId: "witem-seed-4",
          giftName: "Braided Coiled USB-C Cable",
          category: "Electronics",
          estimatedPrice: 899,
          productLink: "",
          createdAt: nowIso,
          updatedAt: nowIso,
        },
      ],
      updatedAt: nowIso,
    },
    {
      eventId: "evt-winter-2026",
      ownerId: "demo-usr-003",
      hobbies: ["Baking", "Indoor plants"],
      interests: ["Watercolors", "Cozy mysteries"],
      preferredBrands: ["Fabindia"],
      dislikes: ["Wool sweaters"],
      items: [
        {
          itemId: "witem-seed-5",
          giftName: "Terracotta Herb Planter Trio",
          category: "Home & Living",
          estimatedPrice: 1100,
          productLink: "",
          createdAt: nowIso,
          updatedAt: nowIso,
        },
      ],
      updatedAt: nowIso,
    },
  ];

  // Confidential assignment: ownerId -> demo-usr-002 (Jordan).
  // Riya (demo-usr-003) is NOT assigned to ownerId, so ownerId (even as organizer) cannot view Riya's wishlist.
  const assignments: ConfidentialAssignment[] = [
    {
      eventId: "evt-winter-2026",
      giverId: ownerId,
      recipientId: "demo-usr-002",
      recipientName: "Jordan Patel",
      assignedAt: nowIso,
    },
    {
      eventId: "evt-winter-2026",
      giverId: "demo-usr-002",
      recipientId: "demo-usr-003",
      recipientName: "Riya Sharma",
      assignedAt: nowIso,
    },
    {
      eventId: "evt-winter-2026",
      giverId: "demo-usr-003",
      recipientId: ownerId,
      recipientName: ownerName,
      assignedAt: nowIso,
    },
  ];

  const exclusions: ExclusionRule[] = [];
  const restrictionSettings: RestrictionConfigRecord[] = [
    {
      eventId: "evt-winter-2026",
      noSelfAssignment: true,
      excludePreviousYear: true,
      previousYearPairs: [{ giverId: ownerId, recipientId: "demo-usr-003" }],
    },
  ];

  return {
    events,
    participants,
    wishlists,
    assignments,
    exclusions,
    restrictionSettings,
  };
}

function loadStore(storage: StorageAdapter, user?: AuthUser | null): LocalStoreState {
  const raw = storage.getItem(LOCAL_EVENTS_KEY);
  if (!raw) {
    const seed = buildSeedState(user);
    storage.setItem(LOCAL_EVENTS_KEY, JSON.stringify(seed));
    return seed;
  }
  try {
    const parsed = JSON.parse(raw) as Partial<LocalStoreState>;
    if (Array.isArray(parsed?.events) && Array.isArray(parsed?.participants)) {
      const seed = buildSeedState(user);
      const hydrated: LocalStoreState = {
        events: parsed.events,
        participants: parsed.participants,
        wishlists: Array.isArray(parsed.wishlists)
          ? parsed.wishlists
          : seed.wishlists,
        assignments: Array.isArray(parsed.assignments)
          ? parsed.assignments
          : seed.assignments,
        exclusions: Array.isArray(parsed.exclusions) ? parsed.exclusions : [],
        restrictionSettings: Array.isArray(parsed.restrictionSettings)
          ? parsed.restrictionSettings
          : seed.restrictionSettings,
      };
      return hydrated;
    }
  } catch {
    // Re-seed if corrupted
  }
  const seed = buildSeedState(user);
  storage.setItem(LOCAL_EVENTS_KEY, JSON.stringify(seed));
  return seed;
}

function saveStore(state: LocalStoreState, storage: StorageAdapter): void {
  storage.setItem(LOCAL_EVENTS_KEY, JSON.stringify(state));
}

function parseDateEndOfDay(dateStr: string, label: string): Date {
  if (!dateStr?.trim()) {
    throw new Error(`${label} is required.`);
  }
  const normalized =
    dateStr.trim().length === 10 ? `${dateStr.trim()}T23:59:59` : dateStr.trim();
  const parsed = new Date(normalized);
  if (Number.isNaN(parsed.getTime())) {
    throw new Error(`Invalid ${label}.`);
  }
  return parsed;
}

export function validateExchangePayload(
  input: CreateExchangeInput & { status?: EventStatus },
  currentCount = 1
): void {
  if (!input.name || input.name.trim().length < 3) {
    throw new Error("Event name must be at least 3 characters.");
  }

  const eventDate = parseDateEndOfDay(input.eventDate, "event date");
  const deadline = parseDateEndOfDay(
    input.registrationDeadline,
    "registration deadline"
  );
  if (deadline.getTime() > eventDate.getTime()) {
    throw new Error("Registration deadline cannot be after the event date.");
  }

  if (!VALID_CURRENCIES.includes(input.currency)) {
    throw new Error(`Unsupported currency: ${input.currency}`);
  }
  if (
    !Number.isFinite(input.minBudget) ||
    !Number.isFinite(input.maxBudget) ||
    input.minBudget < 0 ||
    input.maxBudget < input.minBudget
  ) {
    throw new Error(
      "Maximum budget must be greater than or equal to minimum budget."
    );
  }
  if (
    !Number.isFinite(input.participantLimit) ||
    input.participantLimit < 2 ||
    input.participantLimit > 500
  ) {
    throw new Error("Participant limit must be between 2 and 500.");
  }
  if (input.participantLimit < currentCount) {
    throw new Error(
      `Participant limit cannot be less than the ${currentCount} current participants.`
    );
  }
  if (input.status && !VALID_STATUSES.includes(input.status)) {
    throw new Error(`Invalid event status: ${input.status}`);
  }
}

function validateWishlistItemInput(input: WishlistItemInput): WishlistItemInput {
  const giftName = (input.giftName || "").trim();
  if (giftName.length < 2 || giftName.length > 120) {
    throw new Error("Gift name must be between 2 and 120 characters.");
  }
  if (!VALID_WISHLIST_CATEGORIES.includes(input.category)) {
    throw new Error(`Unsupported gift category: ${input.category}`);
  }
  const price = Number(input.estimatedPrice);
  if (!Number.isFinite(price) || price < 0 || price > 1_000_000) {
    throw new Error("Estimated price must be between 0 and 1,000,000.");
  }
  const productLink = (input.productLink || "").trim();
  if (productLink) {
    let parsed: URL;
    try {
      parsed = new URL(productLink);
    } catch {
      throw new Error("Product link must be a valid http:// or https:// URL.");
    }
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      throw new Error("Product link must be a valid http:// or https:// URL.");
    }
  }
  return {
    giftName,
    category: input.category,
    estimatedPrice: Math.round(price * 100) / 100,
    productLink,
  };
}

function cleanStringList(values: string[] | undefined): string[] {
  if (!Array.isArray(values)) {
    return [];
  }
  const seen = new Set<string>();
  const cleaned: string[] = [];
  for (const val of values) {
    const trimmed = String(val).trim();
    if (trimmed && !seen.has(trimmed.toLowerCase())) {
      cleaned.push(trimmed);
      seen.add(trimmed.toLowerCase());
    }
  }
  return cleaned;
}

function shuffleInPlace<T>(items: T[]): T[] {
  for (let i = items.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
}

function buildBlockedPairsMap(
  exclusions: ExclusionRule[],
  previousYearPairs: PreviousYearPair[],
  excludePreviousYear: boolean
): Map<string, Set<string>> {
  const blocked = new Map<string, Set<string>>();
  const addEdge = (src: string, dst: string) => {
    if (!blocked.has(src)) {
      blocked.set(src, new Set());
    }
    blocked.get(src)!.add(dst);
  };

  for (const rule of exclusions) {
    addEdge(rule.sourceParticipantId, rule.targetParticipantId);
    if (rule.direction === "mutual") {
      addEdge(rule.targetParticipantId, rule.sourceParticipantId);
    }
  }
  if (excludePreviousYear) {
    for (const pair of previousYearPairs) {
      addEdge(pair.giverId, pair.recipientId);
    }
  }
  return blocked;
}

function findAugmentingPath(
  giver: string,
  adjacency: Map<string, string[]>,
  visitedRecipients: Set<string>,
  recipientToGiver: Map<string, string>
): boolean {
  for (const recipient of adjacency.get(giver) ?? []) {
    if (visitedRecipients.has(recipient)) {
      continue;
    }
    visitedRecipients.add(recipient);
    const currentGiver = recipientToGiver.get(recipient);
    if (
      currentGiver === undefined ||
      findAugmentingPath(currentGiver, adjacency, visitedRecipients, recipientToGiver)
    ) {
      recipientToGiver.set(recipient, giver);
      return true;
    }
  }
  return false;
}

export function generateSecretSantaMatching(
  participantIds: string[],
  exclusions: ExclusionRule[],
  previousYearPairs: PreviousYearPair[],
  excludePreviousYear: boolean
): Map<string, string> {
  if (participantIds.length < 2) {
    throw new Error(
      "At least 2 active (non-withdrawn) participants are required to generate a draw."
    );
  }

  const blocked = buildBlockedPairsMap(
    exclusions,
    previousYearPairs,
    excludePreviousYear
  );
  const adjacency = new Map<string, string[]>();

  for (const giver of participantIds) {
    const giverBlocked = blocked.get(giver) ?? new Set<string>();
    const eligible = participantIds.filter(
      (target) => target !== giver && !giverBlocked.has(target)
    );
    if (eligible.length === 0) {
      throw new Error(
        `No complete valid matching exists: participant ${giver} has no eligible recipients.`
      );
    }
    adjacency.set(giver, shuffleInPlace([...eligible]));
  }

  const givers = shuffleInPlace([...participantIds]);
  const recipientToGiver = new Map<string, string>();
  for (const giver of givers) {
    const visited = new Set<string>();
    if (!findAugmentingPath(giver, adjacency, visited, recipientToGiver)) {
      throw new Error(
        "No complete valid Secret Santa matching exists under the current exclusions."
      );
    }
  }

  const assignments = new Map<string, string>();
  for (const [recipient, giver] of recipientToGiver.entries()) {
    assignments.set(giver, recipient);
  }

  const activeSet = new Set(participantIds);
  const uniqueRecipients = new Set(assignments.values());
  if (
    assignments.size !== participantIds.length ||
    uniqueRecipients.size !== participantIds.length
  ) {
    throw new Error("Invalid matching: duplicate or missing gift recipients.");
  }
  for (const [giver, recipient] of assignments.entries()) {
    if (!activeSet.has(giver) || !activeSet.has(recipient) || giver === recipient) {
      throw new Error("Invalid matching: self-assignment detected.");
    }
    if (blocked.get(giver)?.has(recipient)) {
      throw new Error("Invalid matching: prohibited pair violated.");
    }
  }

  return assignments;
}

export function evaluateRestrictionFeasibility(
  participantIds: string[],
  exclusions: ExclusionRule[],
  previousYearPairs: PreviousYearPair[],
  excludePreviousYear: boolean
): RestrictionFeasibility {
  try {
    generateSecretSantaMatching(
      participantIds,
      exclusions,
      previousYearPairs,
      excludePreviousYear
    );
    return { feasible: true, warnings: [] };
  } catch (err) {
    return {
      feasible: false,
      warnings: [
        err instanceof Error
          ? err.message
          : "No complete valid matching exists under current exclusions.",
      ],
    };
  }
}

function generateUniqueInviteCode(existingCodes: Set<string>): string {
  for (let attempt = 0; attempt < 20; attempt += 1) {
    let token = "";
    for (let i = 0; i < 8; i += 1) {
      token += INVITE_CHARS[Math.floor(Math.random() * INVITE_CHARS.length)];
    }
    const formatted = `${token.slice(0, 4)}-${token.slice(4)}`;
    if (!existingCodes.has(formatted)) {
      return formatted;
    }
  }
  return `SNTA-${Date.now().toString().slice(-4)}`;
}

function evaluateJoinEligibility(
  event: ExchangeEvent,
  participants: ExchangeParticipant[],
  userId: string
): { canJoin: boolean; joinBlockedReason: string | null } {
  const alreadyJoined = participants.some(
    (p) => p.eventId === event.eventId && p.participantId === userId
  );
  if (alreadyJoined) {
    return {
      canJoin: false,
      joinBlockedReason: "You are already registered in this exchange.",
    };
  }
  if (event.status === "completed") {
    return {
      canJoin: false,
      joinBlockedReason: "This exchange has already been completed.",
    };
  }
  if (event.status === "closed") {
    return {
      canJoin: false,
      joinBlockedReason: "Registration is closed for this exchange.",
    };
  }
  const deadline = parseDateEndOfDay(
    event.registrationDeadline,
    "registration deadline"
  );
  if (Date.now() > deadline.getTime()) {
    return {
      canJoin: false,
      joinBlockedReason: "The registration deadline for this exchange has passed.",
    };
  }
  if (event.participantCount >= event.participantLimit) {
    return {
      canJoin: false,
      joinBlockedReason: "This exchange has reached its participant limit.",
    };
  }
  return { canJoin: true, joinBlockedReason: null };
}

function ensureEventMember(
  store: LocalStoreState,
  eventId: string,
  userId: string
): ExchangeEvent {
  const event = store.events.find((e) => e.eventId === eventId);
  if (!event) {
    throw new Error("Exchange not found.");
  }
  const isMember =
    event.organizerId === userId ||
    store.participants.some(
      (p) => p.eventId === eventId && p.participantId === userId
    );
  if (!isMember) {
    throw new Error("You must be a participant in this exchange.");
  }
  return event;
}

function emptyWishlist(eventId: string, ownerId: string): PrivateWishlist {
  return {
    eventId,
    ownerId,
    hobbies: [],
    interests: [],
    preferredBrands: [],
    dislikes: [],
    items: [],
    updatedAt: "",
  };
}

/**
 * Local persistence implementation for SantaSync events, private wishlists, and restrictions.
 */
export function createLocalEventStore(storage: StorageAdapter = defaultStorage) {
  return {
    getDashboard(user: AuthUser): DashboardSummary {
      const store = loadStore(storage, user);
      const userEventMap = new Map(
        store.participants
          .filter((p) => p.participantId === user.id)
          .map((p) => [p.eventId, p.role])
      );
      const userEvents = store.events
        .filter((evt) => evt.organizerId === user.id || userEventMap.has(evt.eventId))
        .map((evt) => ({
          ...evt,
          userRole:
            evt.organizerId === user.id
              ? ("organizer" as const)
              : userEventMap.get(evt.eventId) || ("participant" as const),
        }))
        .sort((a, b) => a.eventDate.localeCompare(b.eventDate));

      return buildDashboardSummary(userEvents);
    },

    createExchange(user: AuthUser, input: CreateExchangeInput): ExchangeEvent {
      validateExchangePayload(input, 1);
      const store = loadStore(storage, user);
      const existingCodes = new Set(store.events.map((e) => e.inviteCode));
      const nowIso = new Date().toISOString();
      const eventId = `evt-${Date.now().toString(36)}-${Math.random()
        .toString(36)
        .slice(2, 6)}`;

      const created: ExchangeEvent = {
        eventId,
        name: input.name.trim(),
        description: input.description.trim(),
        eventDate: input.eventDate,
        registrationDeadline: input.registrationDeadline,
        minBudget: Number(input.minBudget),
        maxBudget: Number(input.maxBudget),
        currency: input.currency || "INR",
        participantLimit: Number(input.participantLimit),
        participantCount: 1,
        rules: input.rules.map((r) => r.trim()).filter(Boolean),
        inviteCode: generateUniqueInviteCode(existingCodes),
        status: "upcoming",
        organizerId: user.id,
        organizerName: user.name,
        userRole: "organizer",
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      store.events.unshift(created);
      store.participants.push({
        participantId: user.id,
        eventId,
        displayName: user.name,
        email: user.email,
        role: "organizer",
        registrationStatus: "confirmed",
        joinedAt: nowIso,
      });
      saveStore(store, storage);
      return created;
    },

    lookupByInviteCode(user: AuthUser, code: string): InviteLookupResult {
      const normalized = code.trim().toUpperCase();
      if (!normalized) {
        throw new Error("Please enter an invitation code.");
      }
      const store = loadStore(storage, user);
      const event = store.events.find(
        (evt) => evt.inviteCode.toUpperCase() === normalized
      );
      if (!event) {
        throw new Error("No exchange found for that invitation code.");
      }
      return {
        event,
        ...evaluateJoinEligibility(event, store.participants, user.id),
      };
    },

    joinExchange(
      user: AuthUser,
      inviteCode: string,
      displayName?: string
    ): ExchangeEvent {
      const normalized = inviteCode.trim().toUpperCase();
      if (!normalized) {
        throw new Error("Invitation code is required.");
      }

      const store = loadStore(storage, user);
      const index = store.events.findIndex(
        (evt) => evt.inviteCode.toUpperCase() === normalized
      );
      if (index === -1) {
        throw new Error("No exchange found for that invitation code.");
      }

      const targetEvent = store.events[index];
      const eligibility = evaluateJoinEligibility(
        targetEvent,
        store.participants,
        user.id
      );
      if (!eligibility.canJoin) {
        throw new Error(
          eligibility.joinBlockedReason || "Cannot join this exchange."
        );
      }

      const nowIso = new Date().toISOString();
      const updatedEvent: ExchangeEvent = {
        ...targetEvent,
        participantCount: targetEvent.participantCount + 1,
        updatedAt: nowIso,
      };
      store.events[index] = updatedEvent;
      store.participants.push({
        participantId: user.id,
        eventId: targetEvent.eventId,
        displayName: (displayName || user.name).trim() || user.name,
        email: user.email,
        role: "participant",
        registrationStatus: "confirmed",
        joinedAt: nowIso,
      });
      saveStore(store, storage);
      return updatedEvent;
    },

    getExchangeDetail(user: AuthUser, eventId: string): ExchangeDetail {
      const store = loadStore(storage, user);
      const event = store.events.find((evt) => evt.eventId === eventId);
      if (!event) {
        throw new Error("Exchange not found.");
      }
      const participants = store.participants
        .filter((p) => p.eventId === eventId)
        .sort((a, b) => {
          if (a.role !== b.role) {
            return a.role === "organizer" ? -1 : 1;
          }
          return a.joinedAt.localeCompare(b.joinedAt);
        });
      const hasAccess =
        event.organizerId === user.id ||
        participants.some((p) => p.participantId === user.id);
      if (!hasAccess) {
        throw new Error("You do not have access to this exchange.");
      }
      return {
        event,
        participants,
        isOrganizer: event.organizerId === user.id,
      };
    },

    updateExchange(
      user: AuthUser,
      eventId: string,
      input: UpdateExchangeInput
    ): ExchangeEvent {
      const store = loadStore(storage, user);
      const index = store.events.findIndex((evt) => evt.eventId === eventId);
      if (index === -1) {
        throw new Error("Exchange not found.");
      }
      const existing = store.events[index];
      if (existing.organizerId !== user.id) {
        throw new Error("Only the organizer can update event settings.");
      }
      validateExchangePayload(input, existing.participantCount);
      const updated: ExchangeEvent = {
        ...existing,
        name: input.name.trim(),
        description: input.description.trim(),
        eventDate: input.eventDate,
        registrationDeadline: input.registrationDeadline,
        minBudget: Number(input.minBudget),
        maxBudget: Number(input.maxBudget),
        currency: input.currency,
        participantLimit: Number(input.participantLimit),
        rules: input.rules.map((r) => r.trim()).filter(Boolean),
        status: input.status,
        updatedAt: new Date().toISOString(),
      };
      store.events[index] = updated;
      saveStore(store, storage);
      return updated;
    },

    updateParticipantStatus(
      user: AuthUser,
      eventId: string,
      participantId: string,
      registrationStatus: RegistrationStatus
    ): ExchangeParticipant {
      const store = loadStore(storage, user);
      const event = store.events.find((evt) => evt.eventId === eventId);
      if (!event) {
        throw new Error("Exchange not found.");
      }
      if (event.organizerId !== user.id) {
        throw new Error("Only the organizer can update participant status.");
      }
      const pIndex = store.participants.findIndex(
        (p) => p.eventId === eventId && p.participantId === participantId
      );
      if (pIndex === -1) {
        throw new Error("Participant not found.");
      }
      const updated: ExchangeParticipant = {
        ...store.participants[pIndex],
        registrationStatus,
      };
      store.participants[pIndex] = updated;
      saveStore(store, storage);
      return updated;
    },

    removeParticipant(
      user: AuthUser,
      eventId: string,
      participantId: string
    ): { participantCount: number } {
      const store = loadStore(storage, user);
      const eIndex = store.events.findIndex((evt) => evt.eventId === eventId);
      if (eIndex === -1) {
        throw new Error("Exchange not found.");
      }
      const event = store.events[eIndex];
      if (event.organizerId !== user.id) {
        throw new Error("Only the organizer can remove participants.");
      }
      if (participantId === event.organizerId) {
        throw new Error("The exchange organizer cannot be removed.");
      }
      const exists = store.participants.some(
        (p) => p.eventId === eventId && p.participantId === participantId
      );
      if (!exists) {
        throw new Error("Participant not found.");
      }

      store.participants = store.participants.filter(
        (p) => !(p.eventId === eventId && p.participantId === participantId)
      );
      store.exclusions = store.exclusions.filter(
        (rule) =>
          !(
            rule.eventId === eventId &&
            (rule.sourceParticipantId === participantId ||
              rule.targetParticipantId === participantId)
          )
      );
      const nextCount = Math.max(1, event.participantCount - 1);
      store.events[eIndex] = {
        ...event,
        participantCount: nextCount,
        updatedAt: new Date().toISOString(),
      };
      saveStore(store, storage);
      return { participantCount: nextCount };
    },

    // --- Confidential Assignments & Private Wishlists ---

    seedConfidentialAssignment(
      eventId: string,
      assignment: Omit<ConfidentialAssignment, "eventId">
    ): void {
      const store = loadStore(storage);
      store.assignments = store.assignments.filter(
        (a) => !(a.eventId === eventId && a.giverId === assignment.giverId)
      );
      store.assignments.push({ eventId, ...assignment });
      saveStore(store, storage);
    },

    getMyAssignment(user: AuthUser, eventId: string): MyAssignmentResponse {
      const store = loadStore(storage, user);
      ensureEventMember(store, eventId, user.id);
      const assignment =
        store.assignments.find(
          (a) => a.eventId === eventId && a.giverId === user.id
        ) ?? null;
      return {
        assigned: Boolean(assignment),
        assignment,
      };
    },

    getMyReveal(user: AuthUser, eventId: string): MyAssignmentRevealResponse {
      const store = loadStore(storage, user);
      const event = ensureEventMember(store, eventId, user.id);
      const eventSummary = {
        eventId: event.eventId,
        name: event.name,
        eventDate: event.eventDate,
        minBudget: event.minBudget,
        maxBudget: event.maxBudget,
        currency: event.currency,
        status: event.status,
      };

      const assignment =
        store.assignments.find(
          (a) => a.eventId === eventId && a.giverId === user.id
        ) ?? null;

      if (!assignment) {
        return {
          assigned: false,
          event: eventSummary,
          assignment: null,
          recipientWishlist: null,
        };
      }

      const recipientWishlist =
        store.wishlists.find(
          (w) => w.eventId === eventId && w.ownerId === assignment.recipientId
        ) ?? emptyWishlist(eventId, assignment.recipientId);

      return {
        assigned: true,
        event: eventSummary,
        assignment: {
          eventId,
          recipientId: assignment.recipientId,
          recipientName: assignment.recipientName,
          assignedAt: assignment.assignedAt,
          assignmentVersion: `${assignment.recipientId}:${assignment.assignedAt}`,
        },
        recipientWishlist,
      };
    },

    getAllAssignmentsForOrganizer(user: AuthUser, eventId: string): never {
      const store = loadStore(storage, user);
      ensureEventMember(store, eventId, user.id);
      throw new Error(
        "Organizers and participants cannot access confidential assignments."
      );
    },

    getWishlist(
      user: AuthUser,
      eventId: string,
      ownerId: string
    ): PrivateWishlist {
      const store = loadStore(storage, user);
      ensureEventMember(store, eventId, user.id);

      const isOwner = user.id === ownerId;
      const isAssignedGiver =
        !isOwner &&
        store.assignments.some(
          (a) =>
            a.eventId === eventId &&
            a.giverId === user.id &&
            a.recipientId === ownerId
        );

      if (!isOwner && !isAssignedGiver) {
        throw new Error(
          "Forbidden: wishlists are private to their owner and assigned giver."
        );
      }

      const found = store.wishlists.find(
        (w) => w.eventId === eventId && w.ownerId === ownerId
      );
      return found ?? emptyWishlist(eventId, ownerId);
    },

    updateWishlistPreferences(
      user: AuthUser,
      eventId: string,
      ownerId: string,
      input: WishlistPreferencesInput
    ): PrivateWishlist {
      const store = loadStore(storage, user);
      ensureEventMember(store, eventId, user.id);
      if (user.id !== ownerId) {
        throw new Error("Only the wishlist owner can edit their preferences.");
      }

      const nowIso = new Date().toISOString();
      const idx = store.wishlists.findIndex(
        (w) => w.eventId === eventId && w.ownerId === ownerId
      );
      const base = idx >= 0 ? store.wishlists[idx] : emptyWishlist(eventId, ownerId);
      const updated: PrivateWishlist = {
        ...base,
        hobbies: cleanStringList(input.hobbies),
        interests: cleanStringList(input.interests),
        preferredBrands: cleanStringList(input.preferredBrands),
        dislikes: cleanStringList(input.dislikes),
        updatedAt: nowIso,
      };
      if (idx >= 0) {
        store.wishlists[idx] = updated;
      } else {
        store.wishlists.push(updated);
      }
      saveStore(store, storage);
      return updated;
    },

    addWishlistItem(
      user: AuthUser,
      eventId: string,
      ownerId: string,
      input: WishlistItemInput
    ): PrivateWishlist {
      const store = loadStore(storage, user);
      ensureEventMember(store, eventId, user.id);
      if (user.id !== ownerId) {
        throw new Error("Only the wishlist owner can add gift items.");
      }

      const validated = validateWishlistItemInput(input);
      const nowIso = new Date().toISOString();
      const idx = store.wishlists.findIndex(
        (w) => w.eventId === eventId && w.ownerId === ownerId
      );
      const base = idx >= 0 ? store.wishlists[idx] : emptyWishlist(eventId, ownerId);
      const newItem: WishlistItem = {
        itemId: `witem-${Date.now().toString(36)}-${Math.random()
          .toString(36)
          .slice(2, 6)}`,
        ...validated,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      const updated: PrivateWishlist = {
        ...base,
        items: [...base.items, newItem],
        updatedAt: nowIso,
      };
      if (idx >= 0) {
        store.wishlists[idx] = updated;
      } else {
        store.wishlists.push(updated);
      }
      saveStore(store, storage);
      return updated;
    },

    updateWishlistItem(
      user: AuthUser,
      eventId: string,
      ownerId: string,
      itemId: string,
      input: WishlistItemInput
    ): PrivateWishlist {
      const store = loadStore(storage, user);
      ensureEventMember(store, eventId, user.id);
      if (user.id !== ownerId) {
        throw new Error("Only the wishlist owner can edit gift items.");
      }

      const validated = validateWishlistItemInput(input);
      const idx = store.wishlists.findIndex(
        (w) => w.eventId === eventId && w.ownerId === ownerId
      );
      if (idx === -1) {
        throw new Error("Wishlist item not found.");
      }
      const existing = store.wishlists[idx];
      const itemIdx = existing.items.findIndex((i) => i.itemId === itemId);
      if (itemIdx === -1) {
        throw new Error("Wishlist item not found.");
      }

      const nowIso = new Date().toISOString();
      const updatedItems = existing.items.map((item) =>
        item.itemId === itemId ? { ...item, ...validated, updatedAt: nowIso } : item
      );
      const updated: PrivateWishlist = {
        ...existing,
        items: updatedItems,
        updatedAt: nowIso,
      };
      store.wishlists[idx] = updated;
      saveStore(store, storage);
      return updated;
    },

    deleteWishlistItem(
      user: AuthUser,
      eventId: string,
      ownerId: string,
      itemId: string
    ): PrivateWishlist {
      const store = loadStore(storage, user);
      ensureEventMember(store, eventId, user.id);
      if (user.id !== ownerId) {
        throw new Error("Only the wishlist owner can delete gift items.");
      }

      const idx = store.wishlists.findIndex(
        (w) => w.eventId === eventId && w.ownerId === ownerId
      );
      if (idx === -1) {
        throw new Error("Wishlist item not found.");
      }
      const existing = store.wishlists[idx];
      const filtered = existing.items.filter((i) => i.itemId !== itemId);
      if (filtered.length === existing.items.length) {
        throw new Error("Wishlist item not found.");
      }

      const updated: PrivateWishlist = {
        ...existing,
        items: filtered,
        updatedAt: new Date().toISOString(),
      };
      store.wishlists[idx] = updated;
      saveStore(store, storage);
      return updated;
    },

    // --- Matching Restrictions ---

    getRestrictions(user: AuthUser, eventId: string): ExchangeRestrictions {
      const store = loadStore(storage, user);
      ensureEventMember(store, eventId, user.id);

      const settings = store.restrictionSettings.find(
        (s) => s.eventId === eventId
      ) ?? {
        eventId,
        noSelfAssignment: true as const,
        excludePreviousYear: false,
        previousYearPairs: [],
      };
      const exclusions = store.exclusions.filter((r) => r.eventId === eventId);
      const participantIds = store.participants
        .filter(
          (p) =>
            p.eventId === eventId && p.registrationStatus !== "withdrawn"
        )
        .map((p) => p.participantId);

      return {
        eventId,
        noSelfAssignment: true,
        excludePreviousYear: settings.excludePreviousYear,
        previousYearPairs: settings.previousYearPairs,
        exclusions,
        feasibility: evaluateRestrictionFeasibility(
          participantIds,
          exclusions,
          settings.previousYearPairs,
          settings.excludePreviousYear
        ),
      };
    },

    updateRestrictionSettings(
      user: AuthUser,
      eventId: string,
      input: UpdateRestrictionSettingsInput
    ): ExchangeRestrictions {
      const store = loadStore(storage, user);
      const event = ensureEventMember(store, eventId, user.id);
      if (event.organizerId !== user.id) {
        throw new Error(
          "Only the organizer can update matching restriction settings."
        );
      }
      if (input.noSelfAssignment === false) {
        throw new Error(
          "Self-assignment prevention is mandatory and cannot be disabled."
        );
      }

      const participantIds = new Set(
        store.participants
          .filter((p) => p.eventId === eventId)
          .map((p) => p.participantId)
      );
      const cleanedPairs: PreviousYearPair[] = [];
      for (const pair of input.previousYearPairs || []) {
        const giverId = pair.giverId.trim();
        const recipientId = pair.recipientId.trim();
        if (!giverId || !recipientId) {
          throw new Error(
            "Each previous-year pair requires both giver and recipient."
          );
        }
        if (giverId === recipientId) {
          throw new Error(
            "Previous-year pair cannot assign a participant to themselves."
          );
        }
        if (
          !participantIds.has(giverId) ||
          !participantIds.has(recipientId)
        ) {
          throw new Error(
            "Previous-year pairs must reference registered participants."
          );
        }
        cleanedPairs.push({ giverId, recipientId });
      }

      const idx = store.restrictionSettings.findIndex(
        (s) => s.eventId === eventId
      );
      const nextRecord: RestrictionConfigRecord = {
        eventId,
        noSelfAssignment: true,
        excludePreviousYear: Boolean(input.excludePreviousYear),
        previousYearPairs: cleanedPairs,
      };
      if (idx >= 0) {
        store.restrictionSettings[idx] = nextRecord;
      } else {
        store.restrictionSettings.push(nextRecord);
      }
      saveStore(store, storage);
      return this.getRestrictions(user, eventId);
    },

    addExclusion(
      user: AuthUser,
      eventId: string,
      input: AddExclusionInput
    ): ExchangeRestrictions {
      const store = loadStore(storage, user);
      const event = ensureEventMember(store, eventId, user.id);
      if (event.organizerId !== user.id) {
        throw new Error("Only the organizer can add matching exclusions.");
      }

      const sourceId = input.sourceParticipantId.trim();
      const targetId = input.targetParticipantId.trim();
      if (!sourceId || !targetId) {
        throw new Error("Select both participants for the exclusion rule.");
      }
      if (sourceId === targetId) {
        throw new Error(
          "Self-assignment is always prohibited automatically; select two different participants."
        );
      }
      const participantIds = new Set(
        store.participants
          .filter((p) => p.eventId === eventId)
          .map((p) => p.participantId)
      );
      if (!participantIds.has(sourceId) || !participantIds.has(targetId)) {
        throw new Error(
          "Exclusions must reference participants registered in this exchange."
        );
      }
      if (!VALID_DIRECTIONS.includes(input.direction)) {
        throw new Error("Direction must be either 'one-way' or 'mutual'.");
      }
      if (!VALID_RESTRICTION_CATEGORIES.includes(input.category)) {
        throw new Error(`Unsupported restriction category: ${input.category}`);
      }

      const existing = store.exclusions.filter((r) => r.eventId === eventId);
      const overlaps = existing.some((rule) => {
        const samePair =
          rule.sourceParticipantId === sourceId &&
          rule.targetParticipantId === targetId;
        const reversePair =
          rule.sourceParticipantId === targetId &&
          rule.targetParticipantId === sourceId;
        return (
          samePair ||
          (reversePair &&
            (rule.direction === "mutual" || input.direction === "mutual"))
        );
      });
      if (overlaps) {
        throw new Error(
          "An exclusion rule already covers this participant pair."
        );
      }

      store.exclusions.push({
        restrictionId: `rst-${Date.now().toString(36)}-${Math.random()
          .toString(36)
          .slice(2, 6)}`,
        eventId,
        sourceParticipantId: sourceId,
        targetParticipantId: targetId,
        direction: input.direction,
        category: input.category,
        reason: (input.reason || "").trim(),
        createdBy: user.id,
        createdAt: new Date().toISOString(),
      });
      saveStore(store, storage);
      return this.getRestrictions(user, eventId);
    },

    removeExclusion(
      user: AuthUser,
      eventId: string,
      restrictionId: string
    ): ExchangeRestrictions {
      const store = loadStore(storage, user);
      const event = ensureEventMember(store, eventId, user.id);
      if (event.organizerId !== user.id) {
        throw new Error("Only the organizer can remove matching exclusions.");
      }
      const before = store.exclusions.length;
      store.exclusions = store.exclusions.filter(
        (r) => !(r.eventId === eventId && r.restrictionId === restrictionId)
      );
      if (store.exclusions.length === before) {
        throw new Error("Restriction rule not found.");
      }
      saveStore(store, storage);
      return this.getRestrictions(user, eventId);
    },

    generateDraw(user: AuthUser, eventId: string): GenerateDrawResponse {
      const store = loadStore(storage, user);
      const eventIndex = store.events.findIndex((e) => e.eventId === eventId);
      if (eventIndex === -1) {
        throw new Error("Exchange not found.");
      }
      const event = store.events[eventIndex];
      if (event.organizerId !== user.id) {
        throw new Error(
          "Only the exchange organizer can generate the Secret Santa draw."
        );
      }
      if (event.status === "completed") {
        throw new Error("Cannot generate a draw for a completed exchange.");
      }
      if (
        event.drawCompleted ||
        store.assignments.some((a) => a.eventId === eventId)
      ) {
        throw new Error("Draw has already been generated for this exchange.");
      }

      const allParticipants = store.participants.filter(
        (p) => p.eventId === eventId
      );
      const activeParticipants = allParticipants.filter(
        (p) => p.registrationStatus !== "withdrawn"
      );
      const excludedWithdrawnCount =
        allParticipants.length - activeParticipants.length;

      const activeIds = activeParticipants.map((p) => p.participantId);
      const exclusions = store.exclusions.filter((r) => r.eventId === eventId);
      const settings = store.restrictionSettings.find(
        (s) => s.eventId === eventId
      ) ?? {
        eventId,
        noSelfAssignment: true as const,
        excludePreviousYear: false,
        previousYearPairs: [],
      };

      const matching = generateSecretSantaMatching(
        activeIds,
        exclusions,
        settings.previousYearPairs,
        settings.excludePreviousYear
      );

      const nowIso = new Date().toISOString();
      const nameById = new Map(
        activeParticipants.map((p) => [p.participantId, p.displayName])
      );
      for (const [giverId, recipientId] of matching.entries()) {
        store.assignments.push({
          eventId,
          giverId,
          recipientId,
          recipientName: nameById.get(recipientId) || "Participant",
          assignedAt: nowIso,
        });
      }

      const nextStatus: EventStatus =
        event.status === "upcoming" || event.status === "closed"
          ? "active"
          : event.status;

      store.events[eventIndex] = {
        ...event,
        drawCompleted: true,
        drawCompletedAt: nowIso,
        matchedParticipantCount: matching.size,
        status: nextStatus,
        updatedAt: nowIso,
      };
      saveStore(store, storage);

      return {
        drawCompleted: true,
        drawCompletedAt: nowIso,
        matchedParticipantCount: matching.size,
        excludedWithdrawnCount,
        eventStatus: nextStatus,
        message:
          "Secret Santa draw generated! Each participant can now view only their own confidential assignment.",
      };
    },
  };
}
