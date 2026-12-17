import { useState, type FormEvent } from "react";
import {
  CheckCircle2,
  Plus,
  Save,
  Settings,
  Trash2,
  UserCheck,
  Users,
  X,
} from "lucide-react";
import type {
  AddExclusionInput,
  CurrencyCode,
  EventStatus,
  ExchangeEvent,
  ExchangeParticipant,
  ExchangeRestrictions,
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
  onUpdateEvent,
  onUpdateParticipantStatus,
  onRemoveParticipant,
  onAddExclusion,
  onRemoveExclusion,
  onUpdateRestrictionSettings,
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
  const [busyParticipantId, setBusyParticipantId] = useState<string | null>(null);
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    variant: "success" | "error";
    message: string;
  } | null>(null);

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

  async function handleToggleStatus(participant: ExchangeParticipant) {
    setFeedback(null);
    setBusyParticipantId(participant.participantId);
    const nextStatus: RegistrationStatus =
      participant.registrationStatus === "confirmed" ? "pending" : "confirmed";
    try {
      await onUpdateParticipantStatus(participant.participantId, nextStatus);
      setFeedback({
        variant: "success",
        message: `Updated ${participant.displayName}'s registration status to ${nextStatus}.`,
      });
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
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleToggleStatus(participant)}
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

                          {isConfirmingRemove ? (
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
                          )}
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
