import { fetchAuthSession } from "aws-amplify/auth";
import { isCognitoConfigured } from "../config/amplify";
import { env, isApiConfigured } from "../config/env";
import type { AuthUser } from "../types/auth";
import type {
  AddExclusionInput,
  AnonymousThreadsResponse,
  CreateExchangeInput,
  DashboardNotification,
  DashboardSummary,
  DropoutReassignmentResponse,
  ExchangeDetail,
  ExchangeEvent,
  ExchangeParticipant,
  ExchangeRestrictions,
  GenerateDrawResponse,
  GiftDeliveryStatus,
  InviteLookupResult,
  MessageThreadRole,
  MyAssignmentResponse,
  MyAssignmentRevealResponse,
  PrivateWishlist,
  RegistrationStatus,
  UpdateExchangeInput,
  UpdateRestrictionSettingsInput,
  WishlistItemInput,
  WishlistPreferencesInput,
} from "../types/event";
import { buildDashboardSummary } from "../utils/eventFormatters";
import { createLocalEventStore } from "./localEventStore";

const localStore = createLocalEventStore();

async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set("Content-Type", "application/json");

  if (isCognitoConfigured()) {
    const session = await fetchAuthSession();
    const token = session.tokens?.idToken?.toString();
    if (!token) {
      throw new Error("Your Cognito session has expired. Please sign in again.");
    }
    headers.set("Authorization", `Bearer ${token}`);
  }

  const base = env.apiBaseUrl.replace(/\/+$/, "");
  const response = await fetch(`${base}${path}`, {
    ...init,
    headers,
  });
  const data = (await response.json().catch(() => ({}))) as T & {
    error?: string;
    requestId?: string;
  };
  if (!response.ok) {
    const suffix = data.requestId ? ` (ref: ${data.requestId})` : "";
    throw new Error(
      `${data.error || `Request failed (${response.status})`}${suffix}`
    );
  }
  return data;
}

/**
 * Event service routing between AWS API Gateway and local browser persistence.
 */
export const eventService = {
  isUsingRemoteApi(): boolean {
    return isApiConfigured();
  },

  async getDashboard(user: AuthUser): Promise<DashboardSummary> {
    if (isApiConfigured()) {
      const res = await apiFetch<{
        exchanges: ExchangeEvent[];
        notifications?: DashboardNotification[];
      }>("/events");
      const summary = buildDashboardSummary(res.exchanges);
      return {
        ...summary,
        notifications: [
          ...(res.notifications ?? []),
          ...summary.notifications,
        ],
      };
    }
    return localStore.getDashboard(user);
  },

  async createExchange(
    user: AuthUser,
    input: CreateExchangeInput
  ): Promise<ExchangeEvent> {
    if (isApiConfigured()) {
      const res = await apiFetch<{ event: ExchangeEvent }>("/events", {
        method: "POST",
        body: JSON.stringify(input),
      });
      return res.event;
    }
    return localStore.createExchange(user, input);
  },

  async lookupByInviteCode(
    user: AuthUser,
    code: string
  ): Promise<InviteLookupResult> {
    const normalized = code.trim().toUpperCase();
    if (!normalized) {
      throw new Error("Please enter an invitation code.");
    }
    if (isApiConfigured()) {
      return apiFetch<InviteLookupResult>(
        `/events/lookup?code=${encodeURIComponent(normalized)}`
      );
    }
    return localStore.lookupByInviteCode(user, normalized);
  },

  async joinExchange(
    user: AuthUser,
    inviteCode: string,
    displayName?: string
  ): Promise<ExchangeEvent> {
    const normalized = inviteCode.trim().toUpperCase();
    if (!normalized) {
      throw new Error("Invitation code is required.");
    }
    if (isApiConfigured()) {
      const res = await apiFetch<{ event: ExchangeEvent }>("/events/join", {
        method: "POST",
        body: JSON.stringify({ inviteCode: normalized, displayName }),
      });
      return res.event;
    }
    return localStore.joinExchange(user, normalized, displayName);
  },

  async getExchangeDetail(
    user: AuthUser,
    eventId: string
  ): Promise<ExchangeDetail> {
    if (isApiConfigured()) {
      return apiFetch<ExchangeDetail>(`/events/${encodeURIComponent(eventId)}`);
    }
    return localStore.getExchangeDetail(user, eventId);
  },

  async updateExchange(
    user: AuthUser,
    eventId: string,
    input: UpdateExchangeInput
  ): Promise<ExchangeEvent> {
    if (isApiConfigured()) {
      const res = await apiFetch<{ event: ExchangeEvent }>(
        `/events/${encodeURIComponent(eventId)}`,
        {
          method: "PUT",
          body: JSON.stringify(input),
        }
      );
      return res.event;
    }
    return localStore.updateExchange(user, eventId, input);
  },

  async updateParticipantStatus(
    user: AuthUser,
    eventId: string,
    participantId: string,
    registrationStatus: RegistrationStatus
  ): Promise<ExchangeParticipant> {
    if (isApiConfigured()) {
      const res = await apiFetch<{ participant: ExchangeParticipant }>(
        `/events/${encodeURIComponent(eventId)}/participants/${encodeURIComponent(
          participantId
        )}`,
        {
          method: "PATCH",
          body: JSON.stringify({ registrationStatus }),
        }
      );
      return res.participant;
    }
    return localStore.updateParticipantStatus(
      user,
      eventId,
      participantId,
      registrationStatus
    );
  },

  async removeParticipant(
    user: AuthUser,
    eventId: string,
    participantId: string
  ): Promise<{ participantCount: number }> {
    if (isApiConfigured()) {
      return apiFetch<{ participantCount: number }>(
        `/events/${encodeURIComponent(eventId)}/participants/${encodeURIComponent(
          participantId
        )}`,
        {
          method: "DELETE",
        }
      );
    }
    return localStore.removeParticipant(user, eventId, participantId);
  },

  async getMyAssignment(
    user: AuthUser,
    eventId: string
  ): Promise<MyAssignmentResponse> {
    if (isApiConfigured()) {
      return apiFetch<MyAssignmentResponse>(
        `/events/${encodeURIComponent(eventId)}/assignment`
      );
    }
    return localStore.getMyAssignment(user, eventId);
  },

  async getMyReveal(
    user: AuthUser,
    eventId: string
  ): Promise<MyAssignmentRevealResponse> {
    if (isApiConfigured()) {
      return apiFetch<MyAssignmentRevealResponse>(
        `/events/${encodeURIComponent(eventId)}/my-assignment`
      );
    }
    return localStore.getMyReveal(user, eventId);
  },

  async getMyWishlist(
    user: AuthUser,
    eventId: string
  ): Promise<PrivateWishlist> {
    if (isApiConfigured()) {
      const res = await apiFetch<{ wishlist: PrivateWishlist }>(
        `/events/${encodeURIComponent(eventId)}/wishlists/me`
      );
      return res.wishlist;
    }
    return localStore.getWishlist(user, eventId, user.id);
  },

  async getAuthorizedWishlist(
    user: AuthUser,
    eventId: string,
    ownerId: string
  ): Promise<PrivateWishlist> {
    if (isApiConfigured()) {
      const res = await apiFetch<{ wishlist: PrivateWishlist }>(
        `/events/${encodeURIComponent(eventId)}/wishlists/${encodeURIComponent(
          ownerId
        )}`
      );
      return res.wishlist;
    }
    return localStore.getWishlist(user, eventId, ownerId);
  },

  async updateWishlistPreferences(
    user: AuthUser,
    eventId: string,
    input: WishlistPreferencesInput
  ): Promise<PrivateWishlist> {
    if (isApiConfigured()) {
      const res = await apiFetch<{ wishlist: PrivateWishlist }>(
        `/events/${encodeURIComponent(eventId)}/wishlists/me`,
        {
          method: "PUT",
          body: JSON.stringify(input),
        }
      );
      return res.wishlist;
    }
    return localStore.updateWishlistPreferences(user, eventId, user.id, input);
  },

  async addWishlistItem(
    user: AuthUser,
    eventId: string,
    input: WishlistItemInput
  ): Promise<PrivateWishlist> {
    if (isApiConfigured()) {
      const res = await apiFetch<{ wishlist: PrivateWishlist }>(
        `/events/${encodeURIComponent(eventId)}/wishlists/me/items`,
        {
          method: "POST",
          body: JSON.stringify(input),
        }
      );
      return res.wishlist;
    }
    return localStore.addWishlistItem(user, eventId, user.id, input);
  },

  async updateWishlistItem(
    user: AuthUser,
    eventId: string,
    itemId: string,
    input: WishlistItemInput
  ): Promise<PrivateWishlist> {
    if (isApiConfigured()) {
      const res = await apiFetch<{ wishlist: PrivateWishlist }>(
        `/events/${encodeURIComponent(
          eventId
        )}/wishlists/me/items/${encodeURIComponent(itemId)}`,
        {
          method: "PUT",
          body: JSON.stringify(input),
        }
      );
      return res.wishlist;
    }
    return localStore.updateWishlistItem(user, eventId, user.id, itemId, input);
  },

  async deleteWishlistItem(
    user: AuthUser,
    eventId: string,
    itemId: string
  ): Promise<PrivateWishlist> {
    if (isApiConfigured()) {
      const res = await apiFetch<{ wishlist: PrivateWishlist }>(
        `/events/${encodeURIComponent(
          eventId
        )}/wishlists/me/items/${encodeURIComponent(itemId)}`,
        {
          method: "DELETE",
        }
      );
      return res.wishlist;
    }
    return localStore.deleteWishlistItem(user, eventId, user.id, itemId);
  },

  async getRestrictions(
    user: AuthUser,
    eventId: string
  ): Promise<ExchangeRestrictions> {
    if (isApiConfigured()) {
      return apiFetch<ExchangeRestrictions>(
        `/events/${encodeURIComponent(eventId)}/restrictions`
      );
    }
    return localStore.getRestrictions(user, eventId);
  },

  async updateRestrictionSettings(
    user: AuthUser,
    eventId: string,
    input: UpdateRestrictionSettingsInput
  ): Promise<ExchangeRestrictions> {
    if (isApiConfigured()) {
      return apiFetch<ExchangeRestrictions>(
        `/events/${encodeURIComponent(eventId)}/restrictions/settings`,
        {
          method: "PUT",
          body: JSON.stringify(input),
        }
      );
    }
    return localStore.updateRestrictionSettings(user, eventId, input);
  },

  async addExclusion(
    user: AuthUser,
    eventId: string,
    input: AddExclusionInput
  ): Promise<ExchangeRestrictions> {
    if (isApiConfigured()) {
      return apiFetch<ExchangeRestrictions>(
        `/events/${encodeURIComponent(eventId)}/restrictions`,
        {
          method: "POST",
          body: JSON.stringify(input),
        }
      );
    }
    return localStore.addExclusion(user, eventId, input);
  },

  async removeExclusion(
    user: AuthUser,
    eventId: string,
    restrictionId: string
  ): Promise<ExchangeRestrictions> {
    if (isApiConfigured()) {
      return apiFetch<ExchangeRestrictions>(
        `/events/${encodeURIComponent(
          eventId
        )}/restrictions/${encodeURIComponent(restrictionId)}`,
        {
          method: "DELETE",
        }
      );
    }
    return localStore.removeExclusion(user, eventId, restrictionId);
  },

  async generateDraw(
    user: AuthUser,
    eventId: string
  ): Promise<GenerateDrawResponse> {
    if (isApiConfigured()) {
      return apiFetch<GenerateDrawResponse>(
        `/events/${encodeURIComponent(eventId)}/draw`,
        {
          method: "POST",
        }
      );
    }
    return localStore.generateDraw(user, eventId);
  },

  async markGiftPurchased(
    user: AuthUser,
    eventId: string,
    purchasedOrStatus: boolean | GiftDeliveryStatus
  ): Promise<{
    eventId: string;
    giftPurchased: boolean;
    giftDeliveryStatus: GiftDeliveryStatus;
    giftPurchasedAt: string;
  }> {
    const body =
      typeof purchasedOrStatus === "boolean"
        ? { giftPurchased: purchasedOrStatus }
        : { giftDeliveryStatus: purchasedOrStatus };
    if (isApiConfigured()) {
      return apiFetch<{
        eventId: string;
        giftPurchased: boolean;
        giftDeliveryStatus: GiftDeliveryStatus;
        giftPurchasedAt: string;
      }>(`/events/${encodeURIComponent(eventId)}/my-assignment`, {
        method: "PATCH",
        body: JSON.stringify(body),
      });
    }
    return localStore.markGiftPurchased(user, eventId, purchasedOrStatus);
  },

  async getAnonymousMessages(
    user: AuthUser,
    eventId: string
  ): Promise<AnonymousThreadsResponse> {
    if (isApiConfigured()) {
      return apiFetch<AnonymousThreadsResponse>(
        `/events/${encodeURIComponent(eventId)}/messages`
      );
    }
    return localStore.getAnonymousThreads(user, eventId);
  },

  async sendAnonymousMessage(
    user: AuthUser,
    eventId: string,
    threadRole: MessageThreadRole,
    body: string
  ): Promise<AnonymousThreadsResponse> {
    if (isApiConfigured()) {
      return apiFetch<AnonymousThreadsResponse>(
        `/events/${encodeURIComponent(eventId)}/messages`,
        {
          method: "POST",
          body: JSON.stringify({ threadRole, body }),
        }
      );
    }
    return localStore.sendAnonymousMessage(user, eventId, threadRole, body);
  },

  async reassignAfterDropout(
    user: AuthUser,
    eventId: string,
    withdrawnParticipantId?: string,
    expectedAssignmentVersion?: number
  ): Promise<DropoutReassignmentResponse> {
    if (isApiConfigured()) {
      return apiFetch<DropoutReassignmentResponse>(
        `/events/${encodeURIComponent(eventId)}/reassign`,
        {
          method: "POST",
          body: JSON.stringify({
            withdrawnParticipantId,
            expectedAssignmentVersion,
          }),
        }
      );
    }
    return localStore.reassignAfterDropout(
      user,
      eventId,
      withdrawnParticipantId,
      expectedAssignmentVersion
    );
  },
};
