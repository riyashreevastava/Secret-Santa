import { useState, type FormEvent } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Lock,
  Plus,
  RefreshCw,
  Save,
  Settings,
  Shuffle,
  Trash2,
  UserCheck,
  UserMinus,
  Users,
  X,
} from "lucide-react";
import type {
  AddExclusionInput,
  AnonymousParticipationStats,
  CurrencyCode,
  DropoutReassignmentResponse,
  EventStatus,
  ExchangeEvent,
  ExchangeParticipant,
  ExchangeRestrictions,
  GenerateDrawResponse,
  RegistrationStatus,
  UpdateExchangeInput,
  UpdateRestrictionSettingsInput,
} from "../../types/event";
import { formatDisplayDate } from "../../utils/eventFormatters";
import { SectionCard } from "../SectionCard";
import { AlertBanner } from "../ui/AlertBanner";
import { FormField } from "../ui/FormField";
import { RestrictionsPanel } from "./RestrictionsPanel";
import { RegistrationStatusBadge } from "./StatusBadge";

interface OrganizerPanelProps {
  event: ExchangeEvent;
  participants: ExchangeParticipant[];
  restrictions: ExchangeRestrictions | null;
  participationStats?: AnonymousParticipationStats | null;
  onUpdateEvent: (input: UpdateExchangeInput) => Promise<void>;
  onUpdateParticipantStatus: (
    participantId: string,
    status: RegistrationStatus
  ) => Promise<void>;
  onRemoveParticipant: (participantId: string) => Promise<void>;
  onAddExclusion: (input: AddExclusionInput) => Promise<void>;
  onRemoveExclusion: (restrictionId: string) => Promise<void>;
  onUpdateRestrictionSettings: (
    input: UpdateRestrictionSettingsInput
  ) => Promise<void>;
  onGenerateDraw: () => Promise<GenerateDrawResponse>;
  onReassignAfterDropout: (
    withdrawnParticipantId?: string
  ) => Promise<DropoutReassignmentResponse>;
}

const CURRENCIES: CurrencyCode[] = ["INR", "USD", "EUR", "GBP"];
const STATUS_OPTIONS: { value: EventStatus; label: string }[] = [
  { value: "upcoming", label: "Open / Upcoming" },
  { value: "active", label: "Active" },
  { value: "closed", label: "Closed (No New Joins)" },
  { value: "completed", label: "Completed" },
];

/**
 * Organizer control panel for managing participants, registration status, and event settings.
 */
export function OrganizerPanel({
  event,
  participants,
  restrictions,
  participationStats,
  onUpdateEvent,
  onUpdateParticipantStatus,
  onRemoveParticipant,
  onAddExclusion,
  onRemoveExclusion,
  onUpdateRestrictionSettings,
  onGenerateDraw,
  onReassignAfterDropout,
}: OrganizerPanelProps) {
  const [name, setName] = useState(event.name);
  const [description, setDescription] = useState(event.description);
  const [eventDate, setEventDate] = useState(event.eventDate);
  const [registrationDeadline, setRegistrationDeadline] = useState(
    event.registrationDeadline
  );
  const [currency, setCurrency] = useState<CurrencyCode>(event.currency);
  const [minBudget, setMinBudget] = useState(String(event.minBudget));
  const [maxBudget, setMaxBudget] = useState(String(event.maxBudget));
  const [participantLimit, setParticipantLimit] = useState(
    String(event.participantLimit)
  );
  const [status, setStatus] = useState<EventStatus>(event.status);
  const [rules, setRules] = useState<string[]>(event.rules);
  const [newRule, setNewRule] = useState("");

  const [saving, setSaving] = useState(false);
  const [drawing, setDrawing] = useState(false);
  const [rebalancing, setRebalancing] = useState(false);
  const [confirmDraw, setConfirmDraw] = useState(false);
  const [busyParticipantId, setBusyParticipantId] = useState<string | null>(null);
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    variant: "success" | "error";
    message: string;
  } | null>(null);

  const activeParticipants = participants.filter(
    (p) => p.registrationStatus !== "withdrawn"
  );
  const withdrawnCount = participants.length - activeParticipants.length;
  const drawAlreadyCompleted = Boolean(event.drawCompleted);
  const canGenerateDraw =
    !drawAlreadyCompleted &&
    event.status !== "completed" &&
    activeParticipants.length >= 2 &&
    (restrictions ? restrictions.feasibility.feasible : true);

  async function handleGenerateDraw() {
    setFeedback(null);
    setDrawing(true);
    try {
      const result = await onGenerateDraw();
      setConfirmDraw(false);
      setStatus(result.eventStatus);
      setFeedback({
        variant: "success",
        message: `${result.message} Matched ${result.matchedParticipantCount} active participants.`,
      });
    } catch (err) {
      setFeedback({
        variant: "error",
        message:
          err instanceof Error
            ? err.message
            : "Could not generate Secret Santa draw.",
      });
    } finally {
      setDrawing(false);
    }
  }

  function handleAddRule() {
    const trimmed = newRule.trim();
    if (!trimmed) {
      return;
    }
    setRules((prev) => [...prev, trimmed]);
    setNewRule("");
  }

  function handleRemoveRule(index: number) {
    setRules((prev) => prev.filter((_, idx) => idx !== index));
  }

  async function handleSaveSettings(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setFeedback(null);
    setSaving(true);
    try {
      await onUpdateEvent({
        name,
        description,
        eventDate,
        registrationDeadline,
        currency,
        minBudget: Number(minBudget),
        maxBudget: Number(maxBudget),
        participantLimit: Number(participantLimit),
        rules,
        status,
      });
      setFeedback({
        variant: "success",
        message: "Exchange settings updated successfully.",
      });
    } catch (err) {
      setFeedback({
        variant: "error",
        message:
          err instanceof Error ? err.message : "Failed to update settings.",
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleSetStatus(
    participant: ExchangeParticipant,
    nextStatus: RegistrationStatus
  ) {
    setFeedback(null);
    setBusyParticipantId(participant.participantId);
    try {
      if (nextStatus === "withdrawn" && drawAlreadyCompleted) {
        const res = await onReassignAfterDropout(participant.participantId);
        setFeedback({
          variant: res.reassigned ? "success" : "error",
          message: res.message,
        });
      } else {
        await onUpdateParticipantStatus(participant.participantId, nextStatus);
        setFeedback({
          variant: "success",
          message: `Updated ${participant.displayName}'s registration status to ${nextStatus}.`,
        });
      }
    } catch (err) {
      setFeedback({
        variant: "error",
        message:
          err instanceof Error
            ? err.message
            : "Could not update registration status.",
      });
    } finally {
      setBusyParticipantId(null);
    }
  }

  async function handleManualReassign() {
    setFeedback(null);
    setRebalancing(true);
    try {
      const res = await onReassignAfterDropout();
      setFeedback({
        variant: res.reassigned ? "success" : "error",
        message: res.message,
      });
    } catch (err) {
      setFeedback({
        variant: "error",
        message:
          err instanceof Error
            ? err.message
            : "Could not rebalance assignments.",
      });
    } finally {
      setRebalancing(false);
    }
  }

  async function handleRemove(participant: ExchangeParticipant) {
    setFeedback(null);
    setBusyParticipantId(participant.participantId);
    try {
      await onRemoveParticipant(participant.participantId);
      setConfirmRemoveId(null);
      setFeedback({
        variant: "success",
        message: `Removed ${participant.displayName} from the exchange.`,
      });
    } catch (err) {
      setFeedback({
        variant: "error",
        message:
          err instanceof Error ? err.message : "Could not remove participant.",
      });
    } finally {
      setBusyParticipantId(null);
    }
  }

  return (
    <div className="space-y-6">
      {feedback && (
        <AlertBanner variant={feedback.variant} message={feedback.message} />
      )}

      {/* Anonymous Participation Statistics */}
      {participationStats && (
        <SectionCard
          title="Organizer Dashboard: Anonymous Participation Statistics"
          icon={<Users className="h-5 w-5" />}
        >
          <div className="space-y-4">
            <div className="grid gap-3 text-xs sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-xl border border-gold/30 bg-cream p-3.5">
                <p className="text-forest/65">RSVP Breakdown</p>
                <p className="mt-1 text-base font-bold text-forest">
                  {participationStats.confirmedCount} Confirmed
                </p>
                <p className="mt-0.5 text-[11px] text-forest/70">
                  {participationStats.pendingCount} Pending •{" "}
                  {participationStats.withdrawnCount} Withdrawn
                </p>
              </div>

              <div className="rounded-xl border border-gold/30 bg-cream p-3.5">
                <p className="text-forest/65">Wishlists Completed</p>
                <p className="mt-1 text-base font-bold text-forest">
                  {participationStats.wishlistCompletedCount} /{" "}
                  {participationStats.activeParticipants} (
                  {participationStats.wishlistCompletionPercent}%)
                </p>
                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-cream-200">
                  <div
                    className="h-full rounded-full bg-forest"
                    style={{
                      width: `${Math.min(
                        100,
                        participationStats.wishlistCompletionPercent
                      )}%`,
                    }}
                  />
                </div>
              </div>

              <div className="rounded-xl border border-gold/30 bg-cream p-3.5">
                <p className="text-forest/65">Gifts Purchased</p>
                <p className="mt-1 text-base font-bold text-forest">
                  {participationStats.giftsPurchasedCount} /{" "}
                  {participationStats.activeParticipants} (
                  {participationStats.fulfillmentPercent}%)
                </p>
                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-cream-200">
                  <div
                    className="h-full rounded-full bg-burgundy"
                    style={{
                      width: `${Math.min(
                        100,
                        participationStats.fulfillmentPercent
                      )}%`,
                    }}
                  />
                </div>
              </div>

              <div className="rounded-xl border border-gold/30 bg-cream p-3.5">
                <p className="text-forest/65">Delivery Progress</p>
                <p className="mt-1 text-base font-bold text-forest">
                  {participationStats.giftsDeliveredCount} Delivered
                </p>
                <p className="mt-0.5 text-[11px] text-forest/70">
                  {participationStats.giftsShippedCount} Shipped or Wrapped
                </p>
              </div>
            </div>
            <p className="text-xs text-forest/70">
              Aggregate counts only — individual wishlists, gift statuses, and
              match pairings remain strictly confidential.
            </p>
          </div>
        </SectionCard>
      )}

      {/* Generate Secret Santa Draw */}
      <SectionCard
        title="Organizer Panel: Secret Santa Draw Engine"
        icon={<Shuffle className="h-5 w-5" />}
      >
        <div className="space-y-4">
          <div className="grid gap-3 rounded-xl border border-gold/30 bg-cream p-4 text-sm sm:grid-cols-3">
            <div>
              <p className="text-xs text-forest/65">Active Participants</p>
              <p className="mt-0.5 text-lg font-bold text-forest">
                {activeParticipants.length}
              </p>
            </div>
            <div>
              <p className="text-xs text-forest/65">Withdrawn (Excluded)</p>
              <p className="mt-0.5 text-lg font-bold text-burgundy">
                {withdrawnCount}
              </p>
            </div>
            <div>
              <p className="text-xs text-forest/65">Draw Status</p>
              <p className="mt-0.5 text-sm font-semibold text-forest">
                {drawAlreadyCompleted
                  ? `Completed (${event.matchedParticipantCount || activeParticipants.length} matched)`
                  : "Not Generated Yet"}
              </p>
            </div>
          </div>

          <div className="flex items-start gap-2 rounded-xl border border-gold/40 bg-forest px-4 py-2.5 text-xs text-cream">
            <Lock className="mt-0.5 h-4 w-4 shrink-0 text-gold" />
            <span>
              Confidentiality Guarantee: The matching engine runs randomized
              bipartite augmenting-path matching on the backend and never exposes
              complete participant assignments to the frontend or organizer.
            </span>
          </div>

          {drawAlreadyCompleted ? (
            <div className="space-y-4">
              {event.drawBlocked ? (
                <div className="space-y-3 rounded-2xl border border-burgundy/50 bg-burgundy/10 p-4 text-sm">
                  <div className="flex items-start gap-2.5 text-burgundy-900">
                    <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
                    <div>
                      <p className="font-bold">
                        Organizer Intervention Required — Draw Blocked
                      </p>
                      <p className="mt-1 text-xs text-forest/85">
                        {event.drawBlockedReason ||
                          "No valid automatic reassignment existed after a withdrawal. The prior draw has been preserved and paused from active use."}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <p className="text-xs text-forest/75">
                      Adjust exclusion rules below or add a replacement
                      participant, then retry reassignment.
                    </p>
                    <button
                      type="button"
                      disabled={rebalancing}
                      onClick={handleManualReassign}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-burgundy px-4 py-2 text-xs font-semibold text-cream hover:bg-burgundy-700 disabled:opacity-60"
                    >
                      <RefreshCw className="h-3.5 w-3.5 text-gold" />
                      <span>
                        {rebalancing ? "Rebalancing..." : "Retry Reassignment"}
                      </span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <AlertBanner
                    variant="success"
                    message={`Draw completed${
                      event.drawCompletedAt
                        ? ` on ${formatDisplayDate(event.drawCompletedAt)}`
                        : ""
                    } (v${event.assignmentVersion || 1}). Duplicate draws are locked.`}
                  />
                  <button
                    type="button"
                    disabled={rebalancing}
                    onClick={handleManualReassign}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-forest/30 bg-cream px-3.5 py-2 text-xs font-semibold text-forest hover:bg-cream-200 disabled:opacity-60"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    <span>
                      {rebalancing
                        ? "Rebalancing..."
                        : "Rebalance Active Matches"}
                    </span>
                  </button>
                </div>
              )}

              {event.reassignmentStats && (
                <div className="space-y-3 rounded-2xl border border-gold/40 bg-cream p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-bold uppercase tracking-wider text-forest">
                      Anonymous Dropout Reassignment Statistics
                    </p>
                    <span className="rounded-full bg-forest px-2.5 py-0.5 text-[11px] font-semibold text-gold">
                      Strategy:{" "}
                      {event.reassignmentStats.strategy === "direct"
                        ? "Direct Reassignment"
                        : event.reassignmentStats.strategy ===
                            "min_cost_matching"
                          ? "Min-Cost Bipartite Matching"
                          : "Blocked (Preserved)"}
                    </span>
                  </div>
                  <div className="grid gap-3 text-xs sm:grid-cols-4">
                    <div className="rounded-xl border border-gold/25 bg-cream-100 p-3">
                      <p className="text-forest/65">Preservation</p>
                      <p className="mt-0.5 text-lg font-bold text-forest">
                        {event.reassignmentStats.assignmentPreservationPercent}%
                      </p>
                    </div>
                    <div className="rounded-xl border border-gold/25 bg-cream-100 p-3">
                      <p className="text-forest/65">Unchanged / Changed</p>
                      <p className="mt-0.5 text-base font-bold text-forest">
                        {event.reassignmentStats.unchangedAssignmentsCount} /{" "}
                        {event.reassignmentStats.changedAssignmentsCount}
                      </p>
                    </div>
                    <div className="rounded-xl border border-gold/25 bg-cream-100 p-3">
                      <p className="text-forest/65">Purchased Preserved</p>
                      <p className="mt-0.5 text-base font-bold text-forest">
                        {event.reassignmentStats.purchasedGiftsPreservedCount}
                      </p>
                    </div>
                    <div className="rounded-xl border border-gold/25 bg-cream-100 p-3">
                      <p className="text-forest/65">Affected Notified</p>
                      <p className="mt-0.5 text-base font-bold text-burgundy">
                        {event.reassignmentStats.notifiedParticipantsCount}
                      </p>
                    </div>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-forest/75">
                {restrictions && !restrictions.feasibility.feasible
                  ? "Resolve the restriction warnings below before generating the draw."
                  : activeParticipants.length < 2
                    ? "At least 2 active participants are required to generate a draw."
                    : "Ready to assign every active participant a Secret Santa recipient."}
              </p>

              {confirmDraw ? (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={drawing || !canGenerateDraw}
                    onClick={handleGenerateDraw}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-burgundy px-4 py-2 text-sm font-semibold text-cream hover:bg-burgundy-700 disabled:opacity-60"
                  >
                    <CheckCircle2 className="h-4 w-4 text-gold" />
                    <span>
                      {drawing ? "Generating Draw..." : "Confirm & Lock Draw"}
                    </span>
                  </button>
                  <button
                    type="button"
                    disabled={drawing}
                    onClick={() => setConfirmDraw(false)}
                    className="rounded-xl border border-gold/50 px-3 py-2 text-xs font-semibold text-forest hover:bg-cream-200"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={!canGenerateDraw}
                  onClick={() => setConfirmDraw(true)}
                  className="inline-flex items-center gap-2 rounded-xl bg-forest px-5 py-2.5 text-sm font-semibold text-gold shadow-sm transition-colors hover:bg-forest-800 disabled:opacity-50"
                >
                  <Shuffle className="h-4 w-4" />
                  <span>Generate Draw</span>
                </button>
              )}
            </div>
          )}
        </div>
      </SectionCard>

      {/* Participant Management */}
      <SectionCard
        title={`Organizer Panel: Participants (${participants.length} / ${event.participantLimit})`}
        icon={<Users className="h-5 w-5" />}
      >
        <div className="overflow-x-auto">
          <table className="w-full min-w-[600px] text-left text-sm">
            <thead>
              <tr className="border-b border-gold/30 text-xs uppercase tracking-wider text-forest/65">
                <th className="pb-3 pr-4">Participant</th>
                <th className="pb-3 pr-4">Role</th>
                <th className="pb-3 pr-4">Registration</th>
                <th className="pb-3 pr-4">Joined</th>
                <th className="pb-3 text-right">Controls</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gold/20">
              {participants.map((participant) => {
                const isOrganizerRow = participant.role === "organizer";
                const isBusy = busyParticipantId === participant.participantId;
                const isConfirmingRemove =
                  confirmRemoveId === participant.participantId;

                return (
                  <tr key={participant.participantId}>
                    <td className="py-3 pr-4">
                      <div className="font-semibold text-forest">
                        {participant.displayName}
                      </div>
                      <div className="text-xs text-forest/65">
                        {participant.email || "No email provided"}
                      </div>
                    </td>
                    <td className="py-3 pr-4 capitalize text-forest/80">
                      {participant.role}
                    </td>
                    <td className="py-3 pr-4">
                      <RegistrationStatusBadge
                        status={participant.registrationStatus}
                      />
                    </td>
                    <td className="py-3 pr-4 text-xs text-forest/75">
                      {formatDisplayDate(participant.joinedAt)}
                    </td>
                    <td className="py-3 text-right">
                      {isOrganizerRow ? (
                        <span className="text-xs font-medium text-forest/55">
                          Organizer locked
                        </span>
                      ) : (
                        <div className="inline-flex flex-wrap items-center justify-end gap-2">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() =>
                              handleSetStatus(
                                participant,
                                participant.registrationStatus === "confirmed"
                                  ? "pending"
                                  : "confirmed"
                              )
                            }
                            className="inline-flex items-center gap-1 rounded-lg border border-forest/25 bg-cream px-2.5 py-1 text-xs font-semibold text-forest hover:bg-cream-200 disabled:opacity-50"
                          >
                            {participant.registrationStatus === "confirmed" ? (
                              <span>Mark Pending</span>
                            ) : (
                              <>
                                <UserCheck className="h-3.5 w-3.5 text-forest" />
                                <span>Confirm</span>
                              </>
                            )}
                          </button>

                          {participant.registrationStatus !== "withdrawn" && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                handleSetStatus(participant, "withdrawn")
                              }
                              className="inline-flex items-center gap-1 rounded-lg border border-gold/60 bg-gold/15 px-2.5 py-1 text-xs font-semibold text-forest hover:bg-gold/30 disabled:opacity-50"
                            >
                              <UserMinus className="h-3.5 w-3.5 text-burgundy" />
                              <span>Withdraw</span>
                            </button>
                          )}

                          {!drawAlreadyCompleted &&
                            (isConfirmingRemove ? (
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => handleRemove(participant)}
                                  className="inline-flex items-center gap-1 rounded-lg bg-burgundy px-2.5 py-1 text-xs font-semibold text-cream hover:bg-burgundy-700 disabled:opacity-50"
                                >
                                  <CheckCircle2 className="h-3.5 w-3.5" />
                                  <span>Confirm</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmRemoveId(null)}
                                  className="rounded-lg border border-gold/40 p-1 text-forest/70 hover:bg-cream-200"
                                  aria-label="Cancel removal"
                                >
                                  <X className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() =>
                                  setConfirmRemoveId(participant.participantId)
                                }
                                className="inline-flex items-center gap-1 rounded-lg border border-burgundy/30 bg-burgundy/10 px-2.5 py-1 text-xs font-semibold text-burgundy hover:bg-burgundy hover:text-cream disabled:opacity-50"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                                <span>Remove</span>
                              </button>
                            ))}
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </SectionCard>

      {/* Event Settings */}
      <SectionCard
        title="Organizer Panel: Event Settings"
        icon={<Settings className="h-5 w-5" />}
      >
        <form onSubmit={handleSaveSettings} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField
              id="org-name"
              label="Event Name"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
            />

            <div className="space-y-1.5">
              <label
                htmlFor="org-status"
                className="block text-sm font-medium text-forest"
              >
                Event Status
              </label>
              <select
                id="org-status"
                value={status}
                onChange={(e) => setStatus(e.target.value as EventStatus)}
                className="w-full rounded-xl border border-gold/50 bg-cream-100 px-3.5 py-2.5 text-sm text-forest focus:border-forest focus:outline-none focus:ring-2 focus:ring-gold/50"
              >
                {STATUS_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="org-description"
              className="block text-sm font-medium text-forest"
            >
              Description
            </label>
            <textarea
              id="org-description"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full rounded-xl border border-gold/50 bg-cream-100 px-3.5 py-2 text-sm text-forest focus:border-forest focus:outline-none focus:ring-2 focus:ring-gold/50"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <FormField
              id="org-date"
              label="Event Date"
              type="date"
              required
              value={eventDate}
              onChange={(e) => setEventDate(e.target.value)}
            />
            <FormField
              id="org-deadline"
              label="Registration Deadline"
              type="date"
              required
              value={registrationDeadline}
              onChange={(e) => setRegistrationDeadline(e.target.value)}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-4">
            <div className="space-y-1.5">
              <label
                htmlFor="org-currency"
                className="block text-sm font-medium text-forest"
              >
                Currency
              </label>
              <select
                id="org-currency"
                value={currency}
                onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
                className="w-full rounded-xl border border-gold/50 bg-cream-100 px-3.5 py-2.5 text-sm text-forest focus:border-forest focus:outline-none focus:ring-2 focus:ring-gold/50"
              >
                {CURRENCIES.map((code) => (
                  <option key={code} value={code}>
                    {code}
                  </option>
                ))}
              </select>
            </div>
            <FormField
              id="org-min-budget"
              label="Min Budget"
              type="number"
              min={0}
              required
              value={minBudget}
              onChange={(e) => setMinBudget(e.target.value)}
            />
            <FormField
              id="org-max-budget"
              label="Max Budget"
              type="number"
              min={0}
              required
              value={maxBudget}
              onChange={(e) => setMaxBudget(e.target.value)}
            />
            <FormField
              id="org-limit"
              label="Participant Limit"
              type="number"
              min={Math.max(2, event.participantCount)}
              max={500}
              required
              value={participantLimit}
              onChange={(e) => setParticipantLimit(e.target.value)}
            />
          </div>

          <div className="space-y-2">
            <label className="block text-sm font-medium text-forest">
              Exchange Rules
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                placeholder="Add a rule (e.g., Include a gift note)"
                value={newRule}
                onChange={(e) => setNewRule(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleAddRule();
                  }
                }}
                className="flex-1 rounded-xl border border-gold/50 bg-cream-100 px-3.5 py-2 text-sm text-forest focus:border-forest focus:outline-none focus:ring-2 focus:ring-gold/50"
              />
              <button
                type="button"
                onClick={handleAddRule}
                className="inline-flex items-center gap-1 rounded-xl border border-gold/50 bg-cream px-3.5 py-2 text-xs font-semibold text-forest hover:bg-cream-200"
              >
                <Plus className="h-4 w-4" />
                Add
              </button>
            </div>
            {rules.length > 0 && (
              <ul className="space-y-1.5 pt-1">
                {rules.map((rule, index) => (
                  <li
                    key={`${rule}-${index}`}
                    className="flex items-center justify-between rounded-lg border border-gold/30 bg-cream px-3 py-1.5 text-xs text-forest"
                  >
                    <span>{rule}</span>
                    <button
                      type="button"
                      onClick={() => handleRemoveRule(index)}
                      className="text-burgundy hover:text-burgundy-900"
                      aria-label={`Remove rule ${rule}`}
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-xl bg-burgundy px-5 py-2.5 text-sm font-semibold text-cream shadow-sm transition-colors hover:bg-burgundy-700 disabled:opacity-60"
            >
              <Save className="h-4 w-4 text-gold" />
              <span>{saving ? "Saving..." : "Save Event Settings"}</span>
            </button>
          </div>
        </form>
      </SectionCard>

      {restrictions && (
        <RestrictionsPanel
          participants={participants}
          restrictions={restrictions}
          onAddExclusion={onAddExclusion}
          onRemoveExclusion={onRemoveExclusion}
          onUpdateSettings={onUpdateRestrictionSettings}
        />
      )}
    </div>
  );
}
