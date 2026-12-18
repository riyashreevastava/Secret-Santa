import { useCallback, useEffect, useState } from "react";
import {
  Calendar,
  Check,
  Copy,
  Gift,
  KeyRound,
  Lock,
  Shield,
  UserCheck,
  Users,
} from "lucide-react";
import { Link, useLocation, useParams } from "react-router-dom";
import { PageHeader } from "../components/PageHeader";
import { SectionCard } from "../components/SectionCard";
import { AnonymousMessagesCard } from "../components/events/AnonymousMessagesCard";
import { CountdownBadge } from "../components/events/CountdownBadge";
import { OrganizerPanel } from "../components/events/OrganizerPanel";
import {
  EventStatusBadge,
  RegistrationStatusBadge,
} from "../components/events/StatusBadge";
import { WishlistSection } from "../components/events/WishlistSection";
import { AlertBanner } from "../components/ui/AlertBanner";
import { useAuth } from "../context/AuthContext";
import { eventService } from "../services/eventService";
import type {
  AddExclusionInput,
  AnonymousThreadsResponse,
  DropoutReassignmentResponse,
  ExchangeDetail,
  ExchangeRestrictions,
  MessageThreadRole,
  MyAssignmentResponse,
  PrivateWishlist,
  RegistrationStatus,
  UpdateExchangeInput,
  UpdateRestrictionSettingsInput,
  WishlistItemInput,
  WishlistPreferencesInput,
} from "../types/event";
import {
  formatBudgetRange,
  formatDisplayDate,
} from "../utils/eventFormatters";

interface DetailLocationState {
  notice?: string;
}

/**
 * Exchange room displaying event metadata, countdowns, invite code, participant roster,
 * and the Organizer Panel when the signed-in user is the organizer.
 */
export function ExchangeDetailPage() {
  const { eventId = "" } = useParams();
  const { user } = useAuth();
  const location = useLocation();
  const state = (location.state as DetailLocationState | null) ?? null;

  const [detail, setDetail] = useState<ExchangeDetail | null>(null);
  const [restrictions, setRestrictions] =
    useState<ExchangeRestrictions | null>(null);
  const [myWishlist, setMyWishlist] = useState<PrivateWishlist | null>(null);
  const [assignment, setAssignment] = useState<MyAssignmentResponse | null>(null);
  const [recipientWishlist, setRecipientWishlist] =
    useState<PrivateWishlist | null>(null);
  const [threads, setThreads] = useState<AnonymousThreadsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);

  const loadDetail = useCallback(async () => {
    if (!user || !eventId) {
      return;
    }
    setLoading(true);
    setError("");
    try {
      const [data, rst, mine, myAssign, msgThreads] = await Promise.all([
        eventService.getExchangeDetail(user, eventId),
        eventService.getRestrictions(user, eventId),
        eventService.getMyWishlist(user, eventId),
        eventService.getMyAssignment(user, eventId),
        eventService.getAnonymousMessages(user, eventId),
      ]);
      setDetail(data);
      setRestrictions(rst);
      setMyWishlist(mine);
      setAssignment(myAssign);
      setThreads(msgThreads);
      if (myAssign.assigned && myAssign.assignment) {
        const recWl = await eventService.getAuthorizedWishlist(
          user,
          eventId,
          myAssign.assignment.recipientId
        );
        setRecipientWishlist(recWl);
      } else {
        setRecipientWishlist(null);
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not load exchange details."
      );
    } finally {
      setLoading(false);
    }
  }, [user, eventId]);

  useEffect(() => {
    void loadDetail();
  }, [loadDetail]);

  async function handleCopyInvite() {
    if (!detail) {
      return;
    }
    try {
      await navigator.clipboard.writeText(detail.event.inviteCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  async function handleUpdateEvent(input: UpdateExchangeInput) {
    if (!user || !detail) {
      return;
    }
    const updated = await eventService.updateExchange(
      user,
      detail.event.eventId,
      input
    );
    setDetail((prev) => (prev ? { ...prev, event: updated } : prev));
  }

  async function handleUpdateParticipantStatus(
    participantId: string,
    status: RegistrationStatus
  ) {
    if (!user || !detail) {
      return;
    }
    const updatedParticipant = await eventService.updateParticipantStatus(
      user,
      detail.event.eventId,
      participantId,
      status
    );
    setDetail((prev) =>
      prev
        ? {
            ...prev,
            participants: prev.participants.map((p) =>
              p.participantId === participantId ? updatedParticipant : p
            ),
          }
        : prev
    );
    const updatedRst = await eventService.getRestrictions(
      user,
      detail.event.eventId
    );
    setRestrictions(updatedRst);
  }

  async function handleGenerateDraw() {
    if (!user || !detail) {
      throw new Error("Exchange not loaded.");
    }
    const result = await eventService.generateDraw(user, detail.event.eventId);
    await loadDetail();
    return result;
  }

  async function handleReassignAfterDropout(
    withdrawnParticipantId?: string
  ): Promise<DropoutReassignmentResponse> {
    if (!user || !detail) {
      throw new Error("Exchange not loaded.");
    }
    const result = await eventService.reassignAfterDropout(
      user,
      detail.event.eventId,
      withdrawnParticipantId,
      detail.event.assignmentVersion
    );
    await loadDetail();
    return result;
  }

  async function handleRemoveParticipant(participantId: string) {
    if (!user || !detail) {
      return;
    }
    const res = await eventService.removeParticipant(
      user,
      detail.event.eventId,
      participantId
    );
    setDetail((prev) =>
      prev
        ? {
            ...prev,
            event: { ...prev.event, participantCount: res.participantCount },
            participants: prev.participants.filter(
              (p) => p.participantId !== participantId
            ),
          }
        : prev
    );
    const updatedRst = await eventService.getRestrictions(
      user,
      detail.event.eventId
    );
    setRestrictions(updatedRst);
  }

  async function handleAddExclusion(input: AddExclusionInput) {
    if (!user || !detail) {
      return;
    }
    const updated = await eventService.addExclusion(
      user,
      detail.event.eventId,
      input
    );
    setRestrictions(updated);
  }

  async function handleRemoveExclusion(restrictionId: string) {
    if (!user || !detail) {
      return;
    }
    const updated = await eventService.removeExclusion(
      user,
      detail.event.eventId,
      restrictionId
    );
    setRestrictions(updated);
  }

  async function handleUpdateRestrictionSettings(
    input: UpdateRestrictionSettingsInput
  ) {
    if (!user || !detail) {
      return;
    }
    const updated = await eventService.updateRestrictionSettings(
      user,
      detail.event.eventId,
      input
    );
    setRestrictions(updated);
  }

  async function handleSavePreferences(input: WishlistPreferencesInput) {
    if (!user || !detail) {
      return;
    }
    setMyWishlist(
      await eventService.updateWishlistPreferences(
        user,
        detail.event.eventId,
        input
      )
    );
  }

  async function handleAddWishlistItem(input: WishlistItemInput) {
    if (!user || !detail) {
      return;
    }
    setMyWishlist(
      await eventService.addWishlistItem(user, detail.event.eventId, input)
    );
  }

  async function handleUpdateWishlistItem(
    itemId: string,
    input: WishlistItemInput
  ) {
    if (!user || !detail) {
      return;
    }
    setMyWishlist(
      await eventService.updateWishlistItem(
        user,
        detail.event.eventId,
        itemId,
        input
      )
    );
  }

  async function handleDeleteWishlistItem(itemId: string) {
    if (!user || !detail) {
      return;
    }
    setMyWishlist(
      await eventService.deleteWishlistItem(user, detail.event.eventId, itemId)
    );
  }

  async function handleSendAnonymousMessage(
    threadRole: MessageThreadRole,
    body: string
  ) {
    if (!user || !detail) {
      return;
    }
    const updated = await eventService.sendAnonymousMessage(
      user,
      detail.event.eventId,
      threadRole,
      body
    );
    setThreads(updated);
  }

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="h-28 animate-pulse rounded-2xl border border-gold/30 bg-cream-100" />
        <div className="h-56 animate-pulse rounded-2xl border border-gold/30 bg-cream-100" />
      </div>
    );
  }

  if (error || !detail) {
    return (
      <div className="space-y-4">
        <AlertBanner
          variant="error"
          message={error || "Exchange could not be loaded."}
        />
        <Link
          to="/exchanges"
          className="inline-flex items-center rounded-xl bg-forest px-4 py-2 text-sm font-semibold text-gold"
        >
          Return to Dashboard
        </Link>
      </div>
    );
  }

  const { event, participants, isOrganizer } = detail;

  return (
    <div className="space-y-6">
      <PageHeader
        badge={isOrganizer ? "Organizer View" : "Participant View"}
        title={event.name}
        description={
          event.description ||
          `Organized by ${event.organizerName} • Budget ${formatBudgetRange(
            event.minBudget,
            event.maxBudget,
            event.currency
          )}`
        }
        actions={
          <div className="flex flex-wrap gap-2">
            <Link
              to={`/exchanges/${event.eventId}/reveal`}
              className="inline-flex items-center gap-1.5 rounded-xl bg-burgundy px-4 py-2 text-sm font-semibold text-cream hover:bg-burgundy-700"
            >
              <Gift className="h-4 w-4 text-gold" />
              <span>Open Reveal Page</span>
            </Link>
            <Link
              to="/exchanges"
              className="rounded-xl border border-gold/50 bg-cream-100 px-4 py-2 text-sm font-semibold text-forest hover:bg-cream-200"
            >
              Back to Dashboard
            </Link>
          </div>
        }
      />

      {state?.notice && <AlertBanner variant="success" message={state.notice} />}

      {/* Event Summary + Invite Code */}
      <div className="grid gap-6 lg:grid-cols-3">
        <SectionCard
          title="Exchange Overview"
          icon={<Gift className="h-5 w-5" />}
          className="lg:col-span-2"
        >
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <EventStatusBadge status={event.status} />
              <CountdownBadge targetDate={event.eventDate} prefix="Event" />
              <CountdownBadge
                targetDate={event.registrationDeadline}
                prefix="RSVP"
              />
            </div>

            <dl className="grid gap-4 rounded-xl border border-gold/25 bg-cream p-4 text-sm sm:grid-cols-3">
              <div>
                <dt className="text-xs text-forest/65">Budget ({event.currency})</dt>
                <dd className="mt-0.5 font-semibold text-forest">
                  {formatBudgetRange(
                    event.minBudget,
                    event.maxBudget,
                    event.currency
                  )}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-forest/65">Exchange Date</dt>
                <dd className="mt-0.5 inline-flex items-center gap-1 font-semibold text-forest">
                  <Calendar className="h-3.5 w-3.5 text-burgundy" />
                  {formatDisplayDate(event.eventDate)}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-forest/65">RSVP Deadline</dt>
                <dd className="mt-0.5 font-semibold text-forest">
                  {formatDisplayDate(event.registrationDeadline)}
                </dd>
              </div>
            </dl>

            {event.rules.length > 0 && (
              <div>
                <p className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-forest/65">
                  Rules
                </p>
                <ul className="list-inside list-disc space-y-1 text-sm text-forest/85">
                  {event.rules.map((rule, idx) => (
                    <li key={idx}>{rule}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </SectionCard>

        <SectionCard
          title="Invitation Code"
          icon={<KeyRound className="h-5 w-5" />}
        >
          <div className="space-y-4">
            <div className="rounded-xl border border-gold/40 bg-forest px-4 py-4 text-center text-gold">
              <p className="text-[11px] uppercase tracking-widest text-cream/75">
                Share with participants
              </p>
              <p className="mt-1 font-mono text-2xl font-bold tracking-wider">
                {event.inviteCode}
              </p>
            </div>

            <button
              type="button"
              onClick={handleCopyInvite}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-forest/25 bg-cream px-4 py-2 text-sm font-semibold text-forest hover:bg-cream-200"
            >
              {copied ? (
                <>
                  <Check className="h-4 w-4 text-forest" />
                  <span>Copied Invite Code</span>
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4" />
                  <span>Copy Invite Code</span>
                </>
              )}
            </button>

            <p className="text-xs text-forest/70">
              Registered participants: {event.participantCount} /{" "}
              {event.participantLimit}
            </p>
          </div>
        </SectionCard>
      </div>

      {isOrganizer ? (
        <div className="space-y-6">
          <div className="flex items-center gap-2.5 rounded-xl border border-gold/50 bg-cream-100 px-4 py-3 text-xs text-forest">
            <Lock className="h-4 w-4 shrink-0 text-burgundy" />
            <span>
              Organizer Confidentiality Policy: You can manage participants and
              exclusion rules below, but confidential assignments and other
              participants&apos; unassigned wishlists remain hidden.
            </span>
          </div>
          <OrganizerPanel
            event={event}
            participants={participants}
            restrictions={restrictions}
            participationStats={detail.participationStats}
            onUpdateEvent={handleUpdateEvent}
            onUpdateParticipantStatus={handleUpdateParticipantStatus}
            onRemoveParticipant={handleRemoveParticipant}
            onAddExclusion={handleAddExclusion}
            onRemoveExclusion={handleRemoveExclusion}
            onUpdateRestrictionSettings={handleUpdateRestrictionSettings}
            onGenerateDraw={handleGenerateDraw}
            onReassignAfterDropout={handleReassignAfterDropout}
          />
        </div>
      ) : (
        <SectionCard
          title={`Participants (${participants.length} / ${event.participantLimit})`}
          icon={<Users className="h-5 w-5" />}
        >
          <div className="grid gap-3 sm:grid-cols-2">
            {participants.map((p) => (
              <div
                key={p.participantId}
                className="flex items-center justify-between rounded-xl border border-gold/30 bg-cream px-4 py-3 text-sm"
              >
                <div>
                  <p className="font-semibold text-forest">{p.displayName}</p>
                  <p className="inline-flex items-center gap-1 text-xs capitalize text-forest/70">
                    {p.role === "organizer" && (
                      <Shield className="h-3 w-3 text-gold-600" />
                    )}
                    {p.role}
                  </p>
                </div>
                <RegistrationStatusBadge status={p.registrationStatus} />
              </div>
            ))}
          </div>
        </SectionCard>
      )}

      {assignment?.assigned && assignment.assignment && recipientWishlist && (
        <div className="space-y-3">
          <div className="flex items-center gap-2 text-lg font-bold text-forest">
            <UserCheck className="h-5 w-5 text-burgundy" />
            <h2>
              Your Confidential Assignment: {assignment.assignment.recipientName}
            </h2>
          </div>
          <WishlistSection
            wishlist={recipientWishlist}
            currency={event.currency}
            maxBudget={event.maxBudget}
            readOnly
            title={`${assignment.assignment.recipientName}'s Gift Ideas (${recipientWishlist.items.length})`}
          />
        </div>
      )}

      {myWishlist && (
        <div className="space-y-3">
          <h2 className="text-lg font-bold text-forest">
            Your Private Wishlist for This Exchange
          </h2>
          <WishlistSection
            wishlist={myWishlist}
            currency={event.currency}
            maxBudget={event.maxBudget}
            onSavePreferences={handleSavePreferences}
            onAddItem={handleAddWishlistItem}
            onUpdateItem={handleUpdateWishlistItem}
            onDeleteItem={handleDeleteWishlistItem}
          />
        </div>
      )}

      {threads && (threads.asGiver || threads.asRecipient || threads.drawBlocked) && (
        <AnonymousMessagesCard
          threads={threads}
          onSendMessage={handleSendAnonymousMessage}
        />
      )}
    </div>
  );
}
