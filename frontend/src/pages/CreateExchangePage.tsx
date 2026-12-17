import { useState, type FormEvent } from "react";
import { ArrowRight, Gift, Plus, X } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { PageHeader } from "../components/PageHeader";
import { SectionCard } from "../components/SectionCard";
import { AlertBanner } from "../components/ui/AlertBanner";
import { FormField } from "../components/ui/FormField";
import { useAuth } from "../context/AuthContext";
import { eventService } from "../services/eventService";
import type { CurrencyCode } from "../types/event";

const CURRENCY_OPTIONS: { code: CurrencyCode; label: string }[] = [
  { code: "INR", label: "INR (₹) - Indian Rupee" },
  { code: "USD", label: "USD ($) - US Dollar" },
  { code: "EUR", label: "EUR (€) - Euro" },
  { code: "GBP", label: "GBP (£) - British Pound" },
];

function defaultDateOffset(days: number): string {
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 10);
}

/**
 * Form page for creating a new Secret Santa exchange with INR default budget and rules.
 */
export function CreateExchangePage() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [eventDate, setEventDate] = useState(defaultDateOffset(14));
  const [registrationDeadline, setRegistrationDeadline] = useState(
    defaultDateOffset(7)
  );
  const [currency, setCurrency] = useState<CurrencyCode>("INR");
  const [minBudget, setMinBudget] = useState("500");
  const [maxBudget, setMaxBudget] = useState("1500");
  const [participantLimit, setParticipantLimit] = useState("15");
  const [rules, setRules] = useState<string[]>([
    "Stay within the agreed gift budget",
    "Keep your Secret Santa assignment confidential",
  ]);
  const [newRule, setNewRule] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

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

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!user) {
      return;
    }
    setError("");
    setSubmitting(true);

    try {
      const created = await eventService.createExchange(user, {
        name,
        description,
        eventDate,
        registrationDeadline,
        currency,
        minBudget: Number(minBudget),
        maxBudget: Number(maxBudget),
        participantLimit: Number(participantLimit),
        rules,
      });
      navigate(`/exchanges/${created.eventId}`, {
        state: {
          notice: `Exchange created! Share invite code ${created.inviteCode} with participants.`,
        },
      });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not create exchange."
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader
        badge="Organizer Setup"
        title="Create Secret Santa Exchange"
        description="Configure your exchange dates, INR/currency gift budget, participant cap, and group rules."
        actions={
          <Link
            to="/exchanges"
            className="rounded-xl border border-gold/50 bg-cream-100 px-4 py-2 text-sm font-semibold text-forest hover:bg-cream-200"
          >
            Back to Dashboard
          </Link>
        }
      />

      {error && <AlertBanner variant="error" message={error} />}

      <SectionCard
        title="Exchange Details"
        icon={<Gift className="h-5 w-5" />}
      >
        <form onSubmit={handleSubmit} className="space-y-5">
          <FormField
            id="create-event-name"
            label="Event Name"
            required
            placeholder="e.g., AWS Winter Hackathon Secret Santa"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />

          <div className="space-y-1.5">
            <label
              htmlFor="create-event-description"
              className="block text-sm font-medium text-forest"
            >
              Description
            </label>
            <textarea
              id="create-event-description"
              rows={3}
              placeholder="Share event theme, meetup location, or wrapping instructions..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full rounded-xl border border-gold/50 bg-cream-100 px-3.5 py-2.5 text-sm text-forest placeholder:text-forest/45 focus:border-forest focus:outline-none focus:ring-2 focus:ring-gold/50"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <FormField
              id="create-event-date"
              label="Exchange Event Date"
              type="date"
              required
              value={eventDate}
              onChange={(e) => setEventDate(e.target.value)}
            />
            <FormField
              id="create-deadline"
              label="Registration Deadline"
              type="date"
              required
              hint="Must be on or before the event date."
              value={registrationDeadline}
              onChange={(e) => setRegistrationDeadline(e.target.value)}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-4">
            <div className="space-y-1.5 sm:col-span-2">
              <label
                htmlFor="create-currency"
                className="block text-sm font-medium text-forest"
              >
                Currency
              </label>
              <select
                id="create-currency"
                value={currency}
                onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
                className="w-full rounded-xl border border-gold/50 bg-cream-100 px-3.5 py-2.5 text-sm text-forest focus:border-forest focus:outline-none focus:ring-2 focus:ring-gold/50"
              >
                {CURRENCY_OPTIONS.map((opt) => (
                  <option key={opt.code} value={opt.code}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <FormField
              id="create-min-budget"
              label="Min Budget"
              type="number"
              min={0}
              required
              value={minBudget}
              onChange={(e) => setMinBudget(e.target.value)}
            />
            <FormField
              id="create-max-budget"
              label="Max Budget"
              type="number"
              min={0}
              required
              value={maxBudget}
              onChange={(e) => setMaxBudget(e.target.value)}
            />
          </div>

          <FormField
            id="create-limit"
            label="Participant Limit"
            type="number"
            min={2}
            max={500}
            required
            hint="Minimum 2 participants, maximum 500."
            value={participantLimit}
            onChange={(e) => setParticipantLimit(e.target.value)}
          />

          <div className="space-y-2">
            <label
              htmlFor="create-rule-input"
              className="block text-sm font-medium text-forest"
            >
              Exchange Rules
            </label>
            <div className="flex gap-2">
              <input
                id="create-rule-input"
                type="text"
                placeholder="Add a custom rule..."
                value={newRule}
                onChange={(e) => setNewRule(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleAddRule();
                  }
                }}
                className="flex-1 rounded-xl border border-gold/50 bg-cream-100 px-3.5 py-2 text-sm text-forest placeholder:text-forest/45 focus:border-forest focus:outline-none focus:ring-2 focus:ring-gold/50"
              />
              <button
                type="button"
                onClick={handleAddRule}
                className="inline-flex items-center gap-1 rounded-xl border border-gold/50 bg-cream px-3.5 py-2 text-xs font-semibold text-forest hover:bg-cream-200"
              >
                <Plus className="h-4 w-4" />
                Add Rule
              </button>
            </div>
            {rules.length > 0 && (
              <ul className="space-y-1.5 pt-1">
                {rules.map((rule, index) => (
                  <li
                    key={`${rule}-${index}`}
                    className="flex items-center justify-between rounded-lg border border-gold/30 bg-cream px-3 py-2 text-xs text-forest"
                  >
                    <span>{rule}</span>
                    <button
                      type="button"
                      onClick={() => handleRemoveRule(index)}
                      aria-label={`Remove rule ${rule}`}
                      className="text-burgundy hover:text-burgundy-900"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="flex items-center justify-end gap-3 border-t border-gold/25 pt-4">
            <Link
              to="/exchanges"
              className="rounded-xl border border-forest/25 px-4 py-2.5 text-sm font-semibold text-forest hover:bg-cream-200"
            >
              Cancel
            </Link>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 rounded-xl bg-burgundy px-5 py-2.5 text-sm font-semibold text-cream shadow-sm transition-colors hover:bg-burgundy-700 disabled:opacity-60"
            >
              <span>{submitting ? "Creating..." : "Create Exchange"}</span>
              <ArrowRight className="h-4 w-4 text-gold" />
            </button>
          </div>
        </form>
      </SectionCard>
    </div>
  );
}
