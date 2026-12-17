import { useEffect, useState, type FormEvent } from "react";
import {
  Calendar,
  CheckCircle2,
  KeyRound,
  Search,
  UserPlus,
  Users,
} from "lucide-react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { PageHeader } from "../components/PageHeader";
import { SectionCard } from "../components/SectionCard";
import { CountdownBadge } from "../components/events/CountdownBadge";
import { EventStatusBadge } from "../components/events/StatusBadge";
import { AlertBanner } from "../components/ui/AlertBanner";
import { FormField } from "../components/ui/FormField";
import { useAuth } from "../context/AuthContext";
import { eventService } from "../services/eventService";
import type { InviteLookupResult } from "../types/event";
import {
  formatBudgetRange,
  formatDisplayDate,
} from "../utils/eventFormatters";

/**
 * Join Exchange page: look up an event via invitation code, review details,
 * and confirm participation while blocking duplicates and closed/full events.
 */
export function JoinExchangePage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const initialCode = searchParams.get("code") || "";
  const [inviteCode, setInviteCode] = useState(initialCode);
  const [displayName, setDisplayName] = useState(user?.name || "");
  const [confirmedRules, setConfirmedRules] = useState(true);

  const [lookup, setLookup] = useState<InviteLookupResult | null>(null);
  const [lookingUp, setLookingUp] = useState(false);
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState("");

  async function runLookup(codeToCheck: string) {
    if (!user) {
      return;
    }
    setError("");
    setLookup(null);
    setLookingUp(true);
    try {
      const result = await eventService.lookupByInviteCode(user, codeToCheck);
      setLookup(result);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not find invitation code."
      );
    } finally {
      setLookingUp(false);
    }
  }

  useEffect(() => {
    if (initialCode && user) {
      void runLookup(initialCode);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialCode, user?.id]);

  async function handleLookupSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    await runLookup(inviteCode);
  }

  async function handleJoinSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!user || !lookup) {
      return;
    }
    setError("");
    setJoining(true);
    try {
      const joined = await eventService.joinExchange(
        user,
        lookup.event.inviteCode,
        displayName
      );
      navigate(`/exchanges/${joined.eventId}`, {
        state: {
          notice: `You have joined "${joined.name}"!`,
        },
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not join exchange.");
    } finally {
      setJoining(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader
        badge="Participant RSVP"
        title="Join a Secret Santa Exchange"
        description="Enter your unique invitation code to preview event rules, budget, and confirm participation."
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
        title="1. Enter Invitation Code"
        icon={<KeyRound className="h-5 w-5" />}
      >
        <form
          onSubmit={handleLookupSubmit}
          className="flex flex-col gap-3 sm:flex-row sm:items-end"
        >
          <div className="flex-1">
            <FormField
              id="join-invite-code"
              label="Unique Invitation Code"
              required
              placeholder="e.g., GIFT-2026"
              value={inviteCode}
              onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
            />
          </div>
          <button
            type="submit"
            disabled={lookingUp}
            className="inline-flex h-[42px] items-center justify-center gap-2 rounded-xl bg-forest px-5 text-sm font-semibold text-gold transition-colors hover:bg-forest-800 disabled:opacity-60"
          >
            <Search className="h-4 w-4" />
            <span>{lookingUp ? "Checking..." : "Find Exchange"}</span>
          </button>
        </form>

        {!eventService.isUsingRemoteApi() && (
          <div className="mt-4 flex flex-wrap items-center gap-2 text-xs text-forest/75">
            <span>Demo invite codes:</span>
            <button
              type="button"
              onClick={() => {
                setInviteCode("GIFT-2026");
                void runLookup("GIFT-2026");
              }}
              className="rounded-full border border-gold/50 bg-cream px-2.5 py-0.5 font-mono font-semibold text-forest hover:bg-cream-200"
            >
              GIFT-2026 (Open)
            </button>
            <button
              type="button"
              onClick={() => {
                setInviteCode("LOCK-2026");
                void runLookup("LOCK-2026");
              }}
              className="rounded-full border border-burgundy/30 bg-burgundy/10 px-2.5 py-0.5 font-mono font-semibold text-burgundy hover:bg-burgundy/20"
            >
              LOCK-2026 (Closed)
            </button>
          </div>
        )}
      </SectionCard>

      {lookup && (
        <SectionCard
          title="2. Exchange Details & Confirmation"
          icon={<UserPlus className="h-5 w-5" />}
        >
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-xl font-bold text-forest">
                  {lookup.event.name}
                </h2>
                <p className="text-xs text-forest/70">
                  Organized by {lookup.event.organizerName}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <EventStatusBadge status={lookup.event.status} />
                <CountdownBadge
                  targetDate={lookup.event.registrationDeadline}
                  prefix="RSVP"
                />
              </div>
            </div>

            {lookup.event.description && (
              <p className="text-sm text-forest/85">
                {lookup.event.description}
              </p>
            )}

            <dl className="grid gap-3 rounded-xl border border-gold/30 bg-cream p-4 text-sm sm:grid-cols-3">
              <div>
                <dt className="text-xs text-forest/65">Budget Range</dt>
                <dd className="mt-0.5 font-semibold text-forest">
                  {formatBudgetRange(
                    lookup.event.minBudget,
                    lookup.event.maxBudget,
                    lookup.event.currency
                  )}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-forest/65">Exchange Date</dt>
                <dd className="mt-0.5 inline-flex items-center gap-1 font-semibold text-forest">
                  <Calendar className="h-3.5 w-3.5 text-burgundy" />
                  {formatDisplayDate(lookup.event.eventDate)}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-forest/65">Spots Filled</dt>
                <dd className="mt-0.5 inline-flex items-center gap-1 font-semibold text-forest">
                  <Users className="h-3.5 w-3.5 text-burgundy" />
                  {lookup.event.participantCount} /{" "}
                  {lookup.event.participantLimit}
                </dd>
              </div>
            </dl>

            {lookup.event.rules.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-xs font-semibold uppercase tracking-wider text-forest/65">
                  Exchange Rules
                </p>
                <ul className="list-inside list-disc space-y-1 text-sm text-forest/85">
                  {lookup.event.rules.map((rule, idx) => (
                    <li key={idx}>{rule}</li>
                  ))}
                </ul>
              </div>
            )}

            {!lookup.canJoin ? (
              <div className="space-y-3">
                <AlertBanner
                  variant="error"
                  message={
                    lookup.joinBlockedReason ||
                    "Registration is unavailable for this exchange."
                  }
                />
                {lookup.joinBlockedReason
                  ?.toLowerCase()
                  .includes("already registered") && (
                  <Link
                    to={`/exchanges/${lookup.event.eventId}`}
                    className="inline-flex items-center gap-2 rounded-xl bg-forest px-4 py-2 text-sm font-semibold text-gold hover:bg-forest-800"
                  >
                    Open Exchange Room
                  </Link>
                )}
              </div>
            ) : (
              <form
                onSubmit={handleJoinSubmit}
                className="space-y-4 border-t border-gold/30 pt-4"
              >
                <FormField
                  id="join-display-name"
                  label="Your Display Name for this Exchange"
                  required
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                />

                <label className="flex items-start gap-2.5 text-sm text-forest">
                  <input
                    type="checkbox"
                    required
                    checked={confirmedRules}
                    onChange={(e) => setConfirmedRules(e.target.checked)}
                    className="mt-1 h-4 w-4 rounded border-gold text-burgundy focus:ring-gold"
                  />
                  <span>
                    I confirm my participation and agree to the exchange budget (
                    {formatBudgetRange(
                      lookup.event.minBudget,
                      lookup.event.maxBudget,
                      lookup.event.currency
                    )}
                    ) and rules.
                  </span>
                </label>

                <button
                  type="submit"
                  disabled={joining || !confirmedRules}
                  className="inline-flex items-center gap-2 rounded-xl bg-burgundy px-5 py-2.5 text-sm font-semibold text-cream shadow-sm transition-colors hover:bg-burgundy-700 disabled:opacity-60"
                >
                  <CheckCircle2 className="h-4 w-4 text-gold" />
                  <span>
                    {joining ? "Confirming..." : "Confirm & Join Exchange"}
                  </span>
                </button>
              </form>
            )}
          </div>
        </SectionCard>
      )}
    </div>
  );
}
