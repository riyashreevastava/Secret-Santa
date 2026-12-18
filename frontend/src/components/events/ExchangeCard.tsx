import { ArrowRight, Calendar, Gift, KeyRound, Shield, Users } from "lucide-react";
import { Link } from "react-router-dom";
import type { ExchangeEvent } from "../../types/event";
import {
  formatBudgetRange,
  formatDisplayDate,
} from "../../utils/eventFormatters";
import { CountdownBadge } from "./CountdownBadge";
import { EventStatusBadge } from "./StatusBadge";

/**
 * Reusable exchange summary card for Dashboard active, upcoming, and completed sections.
 */
export function ExchangeCard({ exchange }: { exchange: ExchangeEvent }) {
  const isOrganizer = exchange.userRole === "organizer";

  return (
    <article className="flex flex-col justify-between rounded-2xl border border-gold/40 bg-cream-100 p-5 shadow-sm transition-transform duration-200 hover:-translate-y-0.5">
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <EventStatusBadge status={exchange.status} />
            {exchange.drawBlocked && (
              <span className="inline-flex items-center rounded-full border border-burgundy/40 bg-burgundy/15 px-2.5 py-0.5 text-xs font-semibold text-burgundy-900">
                Draw Paused
              </span>
            )}
          </div>
          <CountdownBadge
            targetDate={
              exchange.status === "upcoming"
                ? exchange.registrationDeadline
                : exchange.eventDate
            }
            prefix={exchange.status === "upcoming" ? "RSVP" : "Exchange"}
          />
        </div>

        <div>
          <h3 className="text-lg font-bold text-forest">{exchange.name}</h3>
          {exchange.description && (
            <p className="mt-1 line-clamp-2 text-sm text-forest/75">
              {exchange.description}
            </p>
          )}
        </div>

        <dl className="grid grid-cols-2 gap-2.5 rounded-xl border border-gold/25 bg-cream p-3 text-xs">
          <div>
            <dt className="text-forest/65">Budget ({exchange.currency})</dt>
            <dd className="mt-0.5 font-semibold text-forest">
              {formatBudgetRange(
                exchange.minBudget,
                exchange.maxBudget,
                exchange.currency
              )}
            </dd>
          </div>
          <div>
            <dt className="text-forest/65">Participants</dt>
            <dd className="mt-0.5 inline-flex items-center gap-1 font-semibold text-forest">
              <Users className="h-3.5 w-3.5 text-burgundy" />
              {exchange.participantCount} / {exchange.participantLimit}
            </dd>
          </div>
          <div>
            <dt className="text-forest/65">Event Date</dt>
            <dd className="mt-0.5 inline-flex items-center gap-1 font-medium text-forest">
              <Calendar className="h-3.5 w-3.5 text-forest/70" />
              {formatDisplayDate(exchange.eventDate)}
            </dd>
          </div>
          <div>
            <dt className="text-forest/65">Invite Code</dt>
            <dd className="mt-0.5 inline-flex items-center gap-1 font-mono font-semibold text-burgundy">
              <KeyRound className="h-3 w-3" />
              {exchange.inviteCode}
            </dd>
          </div>
        </dl>
      </div>

      <div className="mt-4 flex items-center justify-between border-t border-gold/25 pt-3.5">
        <span className="inline-flex items-center gap-1 text-xs font-semibold text-forest/75">
          {isOrganizer && <Shield className="h-3.5 w-3.5 text-gold-600" />}
          {isOrganizer ? "Organizer" : "Participant"}
        </span>

        <div className="flex flex-wrap items-center gap-2">
          {(exchange.drawCompleted || exchange.status === "active") && (
            <Link
              to={`/exchanges/${exchange.eventId}/reveal`}
              className="inline-flex items-center gap-1 rounded-lg bg-burgundy px-3 py-1.5 text-xs font-semibold text-cream transition-colors hover:bg-burgundy-700"
            >
              <Gift className="h-3.5 w-3.5 text-gold" />
              <span>Reveal</span>
            </Link>
          )}
          <Link
            to={`/exchanges/${exchange.eventId}`}
            className="inline-flex items-center gap-1.5 rounded-lg bg-forest px-3.5 py-1.5 text-xs font-semibold text-gold transition-colors hover:bg-forest-800"
          >
            <span>{isOrganizer ? "Manage Exchange" : "View Details"}</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>
    </article>
  );
}
