export type CurrencyCode = "INR" | "USD" | "EUR" | "GBP";

export type EventStatus = "upcoming" | "active" | "closed" | "completed";

export type RegistrationStatus = "confirmed" | "pending" | "withdrawn";

export type ParticipantRole = "organizer" | "participant";

export interface ReassignmentStats {
  strategy: "direct" | "min_cost_matching" | "blocked" | "";
  assignmentVersion: number;
  totalActiveParticipants: number;
  unchangedAssignmentsCount: number;
  changedAssignmentsCount: number;
  assignmentPreservationPercent: number;
  purchasedGiftsPreservedCount: number;
  purchasedGiftsChangedCount: number;
  notifiedParticipantsCount: number;
  interventionRequired: boolean;
  reason: string;
  reassignedAt: string;
}

export interface ExchangeEvent {
  eventId: string;
  name: string;
  description: string;
  eventDate: string;
  registrationDeadline: string;
  minBudget: number;
  maxBudget: number;
  currency: CurrencyCode;
  participantLimit: number;
  participantCount: number;
  rules: string[];
  inviteCode: string;
  status: EventStatus;
  organizerId: string;
  organizerName: string;
  userRole?: ParticipantRole;
  drawCompleted?: boolean;
  drawCompletedAt?: string;
  drawBlocked?: boolean;
  drawBlockedReason?: string;
  assignmentVersion?: number;
  matchedParticipantCount?: number;
  reassignmentStats?: ReassignmentStats | null;
  createdAt: string;
  updatedAt: string;
}

export interface GenerateDrawResponse {
  drawCompleted: boolean;
  drawCompletedAt: string;
  assignmentVersion?: number;
  matchedParticipantCount: number;
  excludedWithdrawnCount: number;
  eventStatus: EventStatus;
  message: string;
}

export interface DropoutReassignmentResponse {
  reassigned: boolean;
  drawBlocked: boolean;
  drawPreserved: boolean;
  interventionRequired: boolean;
  assignmentVersion: number;
  stats: ReassignmentStats;
  message: string;
}

export interface ExchangeParticipant {
  participantId: string;
  eventId: string;
  displayName: string;
  email: string;
  role: ParticipantRole;
  registrationStatus: RegistrationStatus;
  joinedAt: string;
}

export interface CreateExchangeInput {
  name: string;
  description: string;
  eventDate: string;
  registrationDeadline: string;
  minBudget: number;
  maxBudget: number;
  currency: CurrencyCode;
  participantLimit: number;
  rules: string[];
}

export interface UpdateExchangeInput extends CreateExchangeInput {
  status: EventStatus;
}

export interface InviteLookupResult {
  event: ExchangeEvent;
  canJoin: boolean;
  joinBlockedReason: string | null;
}

export type GiftDeliveryStatus =
  | "not_started"
  | "purchased"
  | "shipped"
  | "delivered";

export interface AnonymousParticipationStats {
  totalParticipants: number;
  activeParticipants: number;
  confirmedCount: number;
  pendingCount: number;
  withdrawnCount: number;
  wishlistCompletedCount: number;
  wishlistCompletionPercent: number;
  giftsPurchasedCount: number;
  giftsShippedCount: number;
  giftsDeliveredCount: number;
  fulfillmentPercent: number;
}

export interface ExchangeDetail {
  event: ExchangeEvent;
  participants: ExchangeParticipant[];
  isOrganizer: boolean;
  participationStats?: AnonymousParticipationStats | null;
}

export interface DashboardNotification {
  id: string;
  eventId: string;
  eventName: string;
  type:
    | "deadline"
    | "active"
    | "closed"
    | "reassignment"
    | "message"
    | "gift_status"
    | "info";
  message: string;
  timestamp: string;
}

export interface DashboardSummary {
  active: ExchangeEvent[];
  upcoming: ExchangeEvent[];
  completed: ExchangeEvent[];
  notifications: DashboardNotification[];
}

export type WishlistCategory =
  | "Electronics"
  | "Books & Media"
  | "Fashion & Accessories"
  | "Home & Living"
  | "Hobbies & Crafts"
  | "Food & Beverages"
  | "Experiences"
  | "Other";

export interface WishlistItem {
  itemId: string;
  giftName: string;
  category: WishlistCategory;
  estimatedPrice: number;
  productLink: string;
  createdAt: string;
  updatedAt: string;
}

export interface WishlistItemInput {
  giftName: string;
  category: WishlistCategory;
  estimatedPrice: number;
  productLink: string;
}

export interface WishlistPreferencesInput {
  hobbies: string[];
  interests: string[];
  preferredBrands: string[];
  dislikes: string[];
}

export interface PrivateWishlist {
  eventId: string;
  ownerId: string;
  hobbies: string[];
  interests: string[];
  preferredBrands: string[];
  dislikes: string[];
  items: WishlistItem[];
  updatedAt: string;
}

export interface ConfidentialAssignment {
  eventId: string;
  giverId: string;
  recipientId: string;
  recipientName: string;
  assignedAt: string;
  giftPurchased?: boolean;
  giftDeliveryStatus?: GiftDeliveryStatus;
  assignmentVersion?: number;
}

export interface MyAssignmentResponse {
  assigned: boolean;
  drawBlocked?: boolean;
  drawBlockedReason?: string;
  assignment: ConfidentialAssignment | null;
}

export interface RevealEventSummary {
  eventId: string;
  name: string;
  eventDate: string;
  minBudget: number;
  maxBudget: number;
  currency: CurrencyCode;
  status: EventStatus;
  drawBlocked?: boolean;
  drawBlockedReason?: string;
}

export interface RevealAssignmentInfo {
  eventId: string;
  recipientId: string;
  recipientName: string;
  assignedAt: string;
  giftPurchased?: boolean;
  giftDeliveryStatus?: GiftDeliveryStatus;
  assignmentVersion: string;
}

export interface MyAssignmentRevealResponse {
  assigned: boolean;
  drawBlocked?: boolean;
  drawBlockedReason?: string;
  event: RevealEventSummary;
  assignment: RevealAssignmentInfo | null;
  recipientWishlist: PrivateWishlist | null;
  incomingGiftStatus?: GiftDeliveryStatus | null;
}

export type MessageThreadRole = "as_giver" | "as_recipient";

export interface AnonymousMessage {
  messageId: string;
  eventId: string;
  senderRole: "santa" | "recipient";
  senderAlias: string;
  isMine: boolean;
  body: string;
  createdAt: string;
}

export interface AnonymousMessageThread {
  threadRole: MessageThreadRole;
  otherPartyLabel: string;
  messages: AnonymousMessage[];
}

export interface AnonymousThreadsResponse {
  drawBlocked: boolean;
  asGiver: AnonymousMessageThread | null;
  asRecipient: AnonymousMessageThread | null;
}

export type RestrictionDirection = "one-way" | "mutual";

export type RestrictionCategory =
  | "excluded_pair"
  | "couple"
  | "family"
  | "previous_year";

export interface ExclusionRule {
  restrictionId: string;
  eventId: string;
  sourceParticipantId: string;
  targetParticipantId: string;
  direction: RestrictionDirection;
  category: RestrictionCategory;
  reason: string;
  createdBy: string;
  createdAt: string;
}

export interface PreviousYearPair {
  giverId: string;
  recipientId: string;
}

export interface RestrictionFeasibility {
  feasible: boolean;
  warnings: string[];
}

export interface ExchangeRestrictions {
  eventId: string;
  noSelfAssignment: true;
  excludePreviousYear: boolean;
  previousYearPairs: PreviousYearPair[];
  exclusions: ExclusionRule[];
  feasibility: RestrictionFeasibility;
}

export interface AddExclusionInput {
  sourceParticipantId: string;
  targetParticipantId: string;
  direction: RestrictionDirection;
  category: RestrictionCategory;
  reason?: string;
}

export interface UpdateRestrictionSettingsInput {
  noSelfAssignment?: boolean;
  excludePreviousYear: boolean;
  previousYearPairs: PreviousYearPair[];
}
