import { useState, type FormEvent } from "react";
import {
  ArrowLeftRight,
  ArrowRight,
  History,
  Plus,
  ShieldAlert,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import type {
  AddExclusionInput,
  ExchangeParticipant,
  ExchangeRestrictions,
  PreviousYearPair,
  RestrictionCategory,
  RestrictionDirection,
  UpdateRestrictionSettingsInput,
} from "../../types/event";
import { SectionCard } from "../SectionCard";
import { AlertBanner } from "../ui/AlertBanner";

interface RestrictionsPanelProps {
  participants: ExchangeParticipant[];
  restrictions: ExchangeRestrictions;
  onAddExclusion: (input: AddExclusionInput) => Promise<void>;
  onRemoveExclusion: (restrictionId: string) => Promise<void>;
  onUpdateSettings: (input: UpdateRestrictionSettingsInput) => Promise<void>;
}

const CATEGORY_LABELS: Record<RestrictionCategory, string> = {
  excluded_pair: "Excluded Pair",
  couple: "Couple",
  family: "Family Member",
  previous_year: "Previous Year",
};

/**
 * Organizer panel section for managing matching exclusions, couple/family rules,
 * mandatory self-assignment prevention, and optional previous-year exclusions.
 */
export function RestrictionsPanel({
  participants,
  restrictions,
  onAddExclusion,
  onRemoveExclusion,
  onUpdateSettings,
}: RestrictionsPanelProps) {
  const nameById = new Map(
    participants.map((p) => [p.participantId, p.displayName])
  );

  const [sourceId, setSourceId] = useState(
    participants[0]?.participantId || ""
  );
  const [targetId, setTargetId] = useState(
    participants[1]?.participantId || ""
  );
  const [category, setCategory] =
    useState<RestrictionCategory>("excluded_pair");
  const [direction, setDirection] = useState<RestrictionDirection>("mutual");
  const [reason, setReason] = useState("");

  const [excludePreviousYear, setExcludePreviousYear] = useState(
    restrictions.excludePreviousYear
  );
  const [previousPairs, setPreviousPairs] = useState<PreviousYearPair[]>(
    restrictions.previousYearPairs
  );
  const [prevGiverId, setPrevGiverId] = useState(
    participants[0]?.participantId || ""
  );
  const [prevRecipientId, setPrevRecipientId] = useState(
    participants[1]?.participantId || ""
  );

  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{
    variant: "success" | "error";
    message: string;
  } | null>(null);

  async function handleAddRule(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setFeedback(null);
    setBusy(true);
    try {
      await onAddExclusion({
        sourceParticipantId: sourceId,
        targetParticipantId: targetId,
        direction,
        category,
        reason,
      });
      setReason("");
      setFeedback({
        variant: "success",
        message: "Exclusion rule added.",
      });
    } catch (err) {
      setFeedback({
        variant: "error",
        message:
          err instanceof Error ? err.message : "Could not add exclusion rule.",
      });
    } finally {
      setBusy(false);
    }
  }

  async function handleRemoveRule(restrictionId: string) {
    setFeedback(null);
    setBusy(true);
    try {
      await onRemoveExclusion(restrictionId);
      setFeedback({
        variant: "success",
        message: "Exclusion rule removed.",
      });
    } catch (err) {
      setFeedback({
        variant: "error",
        message:
          err instanceof Error
            ? err.message
            : "Could not remove exclusion rule.",
      });
    } finally {
      setBusy(false);
    }
  }

  function handleAddPreviousPair() {
    setFeedback(null);
    if (!prevGiverId || !prevRecipientId || prevGiverId === prevRecipientId) {
      setFeedback({
        variant: "error",
        message: "Select two different participants for a previous-year pairing.",
      });
      return;
    }
    const exists = previousPairs.some(
      (p) => p.giverId === prevGiverId && p.recipientId === prevRecipientId
    );
    if (exists) {
      return;
    }
    setPreviousPairs((prev) => [
      ...prev,
      { giverId: prevGiverId, recipientId: prevRecipientId },
    ]);
  }

  async function handleSavePreviousYearSettings() {
    setFeedback(null);
    setBusy(true);
    try {
      await onUpdateSettings({
        noSelfAssignment: true,
        excludePreviousYear,
        previousYearPairs: previousPairs,
      });
      setFeedback({
        variant: "success",
        message: "Previous-year exclusion settings saved.",
      });
    } catch (err) {
      setFeedback({
        variant: "error",
        message:
          err instanceof Error
            ? err.message
            : "Could not save restriction settings.",
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <SectionCard
      title="Organizer Panel: Matching Restrictions & Exclusions"
      icon={<ShieldAlert className="h-5 w-5" />}
    >
      <div className="space-y-6">
        {/* Mandatory Self-Assignment Rule & Feasibility */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="inline-flex items-center gap-2 rounded-xl border border-forest/25 bg-forest/5 px-3.5 py-2 text-xs font-semibold text-forest">
            <ShieldCheck className="h-4 w-4 text-forest" />
            <span>No Self-Assignment Policy: Always Enforced</span>
          </div>

          <span
            className={[
              "inline-flex items-center rounded-full border px-3 py-1 text-xs font-semibold",
              restrictions.feasibility.feasible
                ? "border-forest/25 bg-forest/10 text-forest"
                : "border-burgundy/40 bg-burgundy/15 text-burgundy-900",
            ].join(" ")}
          >
            {restrictions.feasibility.feasible
              ? "Valid Matching Graph"
              : "Matching Blocked by Rules"}
          </span>
        </div>

        {!restrictions.feasibility.feasible &&
          restrictions.feasibility.warnings.map((warn, idx) => (
            <AlertBanner key={idx} variant="error" message={warn} />
          ))}

        {feedback && (
          <AlertBanner variant={feedback.variant} message={feedback.message} />
        )}

        {/* Add Exclusion Rule Form */}
        <form
          onSubmit={handleAddRule}
          className="space-y-4 rounded-xl border border-gold/35 bg-cream p-4"
        >
          <p className="text-sm font-semibold text-forest">
            Add Pairwise Exclusion (Couple, Family, or Custom)
          </p>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="space-y-1">
              <label
                htmlFor="rst-source"
                className="block text-xs font-medium text-forest"
              >
                Giver
              </label>
              <select
                id="rst-source"
                value={sourceId}
                onChange={(e) => setSourceId(e.target.value)}
                className="w-full rounded-xl border border-gold/50 bg-cream-100 px-3 py-2 text-sm text-forest"
              >
                {participants.map((p) => (
                  <option key={p.participantId} value={p.participantId}>
                    {p.displayName}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label
                htmlFor="rst-target"
                className="block text-xs font-medium text-forest"
              >
                Cannot Match With
              </label>
              <select
                id="rst-target"
                value={targetId}
                onChange={(e) => setTargetId(e.target.value)}
                className="w-full rounded-xl border border-gold/50 bg-cream-100 px-3 py-2 text-sm text-forest"
              >
                {participants.map((p) => (
                  <option key={p.participantId} value={p.participantId}>
                    {p.displayName}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label
                htmlFor="rst-category"
                className="block text-xs font-medium text-forest"
              >
                Restriction Type
              </label>
              <select
                id="rst-category"
                value={category}
                onChange={(e) =>
                  setCategory(e.target.value as RestrictionCategory)
                }
                className="w-full rounded-xl border border-gold/50 bg-cream-100 px-3 py-2 text-sm text-forest"
              >
                <option value="excluded_pair">Excluded Pair</option>
                <option value="couple">Couple</option>
                <option value="family">Family Member</option>
                <option value="previous_year">Previous Year</option>
              </select>
            </div>

            <div className="space-y-1">
              <label
                htmlFor="rst-direction"
                className="block text-xs font-medium text-forest"
              >
                Direction
              </label>
              <select
                id="rst-direction"
                value={direction}
                onChange={(e) =>
                  setDirection(e.target.value as RestrictionDirection)
                }
                className="w-full rounded-xl border border-gold/50 bg-cream-100 px-3 py-2 text-sm text-forest"
              >
                <option value="mutual">Mutual (Both Ways)</option>
                <option value="one-way">One-Way (Giver → Recipient)</option>
              </select>
            </div>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row">
            <input
              type="text"
              placeholder="Optional note (e.g., Married couple, Siblings)"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="flex-1 rounded-xl border border-gold/50 bg-cream-100 px-3.5 py-2 text-sm text-forest placeholder:text-forest/45"
            />
            <button
              type="submit"
              disabled={busy || participants.length < 2}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-burgundy px-4 py-2 text-sm font-semibold text-cream hover:bg-burgundy-700 disabled:opacity-60"
            >
              <Plus className="h-4 w-4 text-gold" />
              <span>Add Exclusion</span>
            </button>
          </div>
        </form>

        {/* Active Exclusions List */}
        <div className="space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wider text-forest/65">
            Active Exclusion Rules ({restrictions.exclusions.length})
          </p>
          {restrictions.exclusions.length === 0 ? (
            <p className="rounded-xl border border-dashed border-gold/45 bg-cream p-4 text-xs text-forest/70">
              No custom pair exclusions added yet.
            </p>
          ) : (
            <ul className="space-y-2">
              {restrictions.exclusions.map((rule) => {
                const sourceName =
                  nameById.get(rule.sourceParticipantId) ||
                  rule.sourceParticipantId;
                const targetName =
                  nameById.get(rule.targetParticipantId) ||
                  rule.targetParticipantId;
                return (
                  <li
                    key={rule.restrictionId}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-gold/30 bg-cream px-4 py-2.5 text-sm"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-forest">
                        {sourceName}
                      </span>
                      {rule.direction === "mutual" ? (
                        <ArrowLeftRight className="h-4 w-4 text-burgundy" />
                      ) : (
                        <ArrowRight className="h-4 w-4 text-burgundy" />
                      )}
                      <span className="font-semibold text-forest">
                        {targetName}
                      </span>
                      <span className="rounded-full bg-forest/10 px-2.5 py-0.5 text-xs font-medium text-forest">
                        {CATEGORY_LABELS[rule.category]}
                      </span>
                      <span className="rounded-full border border-gold/40 px-2 py-0.5 text-[11px] font-medium text-forest/80">
                        {rule.direction === "mutual" ? "Mutual" : "One-Way"}
                      </span>
                      {rule.reason && (
                        <span className="text-xs text-forest/70">
                          — {rule.reason}
                        </span>
                      )}
                    </div>

                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleRemoveRule(rule.restrictionId)}
                      className="inline-flex items-center gap-1 rounded-lg border border-burgundy/30 bg-burgundy/10 px-2.5 py-1 text-xs font-semibold text-burgundy hover:bg-burgundy hover:text-cream disabled:opacity-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Remove</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Optional Previous-Year Exclusions */}
        <div className="space-y-3 rounded-xl border border-gold/35 bg-cream p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="inline-flex items-center gap-2 text-sm font-semibold text-forest">
              <input
                type="checkbox"
                checked={excludePreviousYear}
                onChange={(e) => setExcludePreviousYear(e.target.checked)}
                className="h-4 w-4 rounded border-gold text-burgundy focus:ring-gold"
              />
              <History className="h-4 w-4 text-burgundy" />
              <span>Enable Optional Previous-Year Exclusions</span>
            </label>

            <button
              type="button"
              disabled={busy}
              onClick={handleSavePreviousYearSettings}
              className="rounded-lg bg-forest px-3.5 py-1.5 text-xs font-semibold text-gold hover:bg-forest-800 disabled:opacity-60"
            >
              Save Previous-Year Settings
            </button>
          </div>

          <div className="flex flex-wrap items-end gap-2">
            <div className="min-w-[160px] flex-1">
              <label
                htmlFor="prev-giver"
                className="block text-xs font-medium text-forest/80"
              >
                Last Year&apos;s Giver
              </label>
              <select
                id="prev-giver"
                value={prevGiverId}
                onChange={(e) => setPrevGiverId(e.target.value)}
                className="mt-1 w-full rounded-lg border border-gold/50 bg-cream-100 px-3 py-1.5 text-xs text-forest"
              >
                {participants.map((p) => (
                  <option key={p.participantId} value={p.participantId}>
                    {p.displayName}
                  </option>
                ))}
              </select>
            </div>
            <div className="min-w-[160px] flex-1">
              <label
                htmlFor="prev-recipient"
                className="block text-xs font-medium text-forest/80"
              >
                Last Year&apos;s Recipient
              </label>
              <select
                id="prev-recipient"
                value={prevRecipientId}
                onChange={(e) => setPrevRecipientId(e.target.value)}
                className="mt-1 w-full rounded-lg border border-gold/50 bg-cream-100 px-3 py-1.5 text-xs text-forest"
              >
                {participants.map((p) => (
                  <option key={p.participantId} value={p.participantId}>
                    {p.displayName}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="button"
              onClick={handleAddPreviousPair}
              className="rounded-lg border border-gold/50 bg-cream-100 px-3 py-1.5 text-xs font-semibold text-forest hover:bg-cream-200"
            >
              Add Pair
            </button>
          </div>

          {previousPairs.length > 0 && (
            <div className="flex flex-wrap gap-2 pt-1">
              {previousPairs.map((pair, idx) => (
                <span
                  key={`${pair.giverId}-${pair.recipientId}-${idx}`}
                  className="inline-flex items-center gap-1.5 rounded-full border border-gold/40 bg-cream-100 px-3 py-1 text-xs text-forest"
                >
                  <span>
                    {nameById.get(pair.giverId) || pair.giverId} →{" "}
                    {nameById.get(pair.recipientId) || pair.recipientId}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setPreviousPairs((prev) =>
                        prev.filter((_, i) => i !== idx)
                      )
                    }
                    className="text-burgundy hover:text-burgundy-900"
                    aria-label="Remove previous-year pair"
                  >
                    ×
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>
      </div>
    </SectionCard>
  );
}
