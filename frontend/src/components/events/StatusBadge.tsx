import type { EventStatus, RegistrationStatus } from "../../types/event";

const EVENT_STATUS_STYLE: Record<EventStatus, { label: string; classes: string }> = {
  active: {
    label: "Active",
    classes: "border-forest/30 bg-forest text-gold",
  },
  upcoming: {
    label: "Open / Upcoming",
    classes: "border-gold/60 bg-gold/20 text-forest",
  },
  closed: {
    label: "Registration Closed",
    classes: "border-burgundy/40 bg-burgundy/15 text-burgundy-900",
  },
  completed: {
    label: "Completed",
    classes: "border-forest/20 bg-cream-200 text-forest/75",
  },
};

const REGISTRATION_STATUS_STYLE: Record<
  RegistrationStatus,
  { label: string; classes: string }
> = {
  confirmed: {
    label: "Confirmed",
    classes: "border-forest/25 bg-forest/10 text-forest",
  },
  pending: {
    label: "Pending",
    classes: "border-gold/60 bg-gold/20 text-forest",
  },
  withdrawn: {
    label: "Withdrawn",
    classes: "border-burgundy/40 bg-burgundy/15 text-burgundy-900",
  },
};

export function EventStatusBadge({ status }: { status: EventStatus }) {
  const cfg = EVENT_STATUS_STYLE[status] || EVENT_STATUS_STYLE.upcoming;
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${cfg.classes}`}
    >
      {cfg.label}
    </span>
  );
}

export function RegistrationStatusBadge({
  status,
}: {
  status: RegistrationStatus;
}) {
  const cfg =
    REGISTRATION_STATUS_STYLE[status] || REGISTRATION_STATUS_STYLE.confirmed;
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${cfg.classes}`}
    >
      {cfg.label}
    </span>
  );
}
