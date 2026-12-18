import type {
  CurrencyCode,
  DashboardNotification,
  DashboardSummary,
  ExchangeEvent,
} from "../types/event.ts";

const CURRENCY_LOCALE: Record<CurrencyCode, string> = {
  INR: "en-IN",
  USD: "en-US",
  EUR: "de-DE",
  GBP: "en-GB",
};

/**
 * Format a numeric budget amount using the event's configured currency (INR default).
 */
export function formatCurrency(
  amount: number,
  currency: CurrencyCode = "INR"
): string {
  try {
    return new Intl.NumberFormat(CURRENCY_LOCALE[currency] || "en-IN", {
      style: "currency",
      currency,
      maximumFractionDigits: 0,
    }).format(amount);
  } catch {
    return `${currency} ${amount}`;
  }
}

/**
 * Format a budget range cleanly for display on cards and detail pages.
 */
export function formatBudgetRange(
  minBudget: number,
  maxBudget: number,
  currency: CurrencyCode = "INR"
): string {
  return `${formatCurrency(minBudget, currency)} – ${formatCurrency(maxBudget, currency)}`;
}

/**
 * Format an ISO date string (YYYY-MM-DD or full ISO) into a readable date.
 */
export function formatDisplayDate(dateStr: string): string {
  if (!dateStr) {
    return "TBD";
  }
  const normalized = dateStr.length === 10 ? `${dateStr}T00:00:00` : dateStr;
  const parsed = new Date(normalized);
  if (Number.isNaN(parsed.getTime())) {
    return dateStr;
  }
  return new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(parsed);
}

/**
 * Compute human-readable countdown text for a target date relative to `now`.
 */
export function getCountdownLabel(
  targetDateStr: string,
  now: Date = new Date()
): { label: string; isPast: boolean; daysRemaining: number } {
  const normalized =
    targetDateStr.length === 10 ? `${targetDateStr}T23:59:59` : targetDateStr;
  const target = new Date(normalized);
  if (Number.isNaN(target.getTime())) {
    return { label: "Date TBD", isPast: false, daysRemaining: 0 };
  }

  const diffMs = target.getTime() - now.getTime();
  if (diffMs <= 0) {
    return { label: "Ended", isPast: true, daysRemaining: 0 };
  }

  const totalHours = Math.floor(diffMs / (1000 * 60 * 60));
  const days = Math.floor(totalHours / 24);
  const hours = totalHours % 24;

  if (days === 0) {
    return {
      label: hours <= 1 ? "Less than 1h left" : `${hours}h left`,
      isPast: false,
      daysRemaining: 0,
    };
  }
  if (days === 1) {
    return {
      label: `1d ${hours}h left`,
      isPast: false,
      daysRemaining: 1,
    };
  }
  return {
    label: `${days}d ${hours}h left`,
    isPast: false,
    daysRemaining: days,
  };
}

/**
 * Bucket exchanges into active, upcoming, and completed lists with dashboard notifications.
 */
export function buildDashboardSummary(
  exchanges: ExchangeEvent[],
  now: Date = new Date()
): DashboardSummary {
  const active: ExchangeEvent[] = [];
  const upcoming: ExchangeEvent[] = [];
  const completed: ExchangeEvent[] = [];
  const notifications: DashboardNotification[] = [];

  for (const exchange of exchanges) {
    if (exchange.status === "completed") {
      completed.push(exchange);
      notifications.push({
        id: `notif-completed-${exchange.eventId}`,
        eventId: exchange.eventId,
        eventName: exchange.name,
        type: "info",
        message: `${exchange.name} is marked completed.`,
        timestamp: exchange.updatedAt || exchange.eventDate,
      });
      continue;
    }

    if (exchange.status === "active") {
      active.push(exchange);
      const eventCountdown = getCountdownLabel(exchange.eventDate, now);
      notifications.push({
        id: `notif-active-${exchange.eventId}`,
        eventId: exchange.eventId,
        eventName: exchange.name,
        type: "active",
        message: `${exchange.name} is active (${eventCountdown.label} until gift exchange).`,
        timestamp: exchange.updatedAt || exchange.eventDate,
      });
      continue;
    }

    // "upcoming" or "closed" before completion appear in upcoming bucket with their status badge
    upcoming.push(exchange);
    const deadlineCountdown = getCountdownLabel(
      exchange.registrationDeadline,
      now
    );
    if (exchange.status === "closed") {
      notifications.push({
        id: `notif-closed-${exchange.eventId}`,
        eventId: exchange.eventId,
        eventName: exchange.name,
        type: "closed",
        message: `Registration for ${exchange.name} is closed.`,
        timestamp: exchange.updatedAt || exchange.registrationDeadline,
      });
    } else if (!deadlineCountdown.isPast && deadlineCountdown.daysRemaining <= 7) {
      notifications.push({
        id: `notif-deadline-${exchange.eventId}`,
        eventId: exchange.eventId,
        eventName: exchange.name,
        type: "deadline",
        message: `Registration deadline for ${exchange.name}: ${deadlineCountdown.label}.`,
        timestamp: exchange.registrationDeadline,
      });
    }
  }

  return { active, upcoming, completed, notifications };
}

export interface ChristmasCountdownParts {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  isChristmasDay: boolean;
}

/**
 * Compute remaining days, hours, minutes, and seconds until Christmas Day.
 */
export function getNextChristmasCountdown(
  now: Date = new Date()
): ChristmasCountdownParts {
  const year = now.getFullYear();
  const isTodayChristmas = now.getMonth() === 11 && now.getDate() === 25;
  if (isTodayChristmas) {
    return {
      days: 0,
      hours: 0,
      minutes: 0,
      seconds: 0,
      isChristmasDay: true,
    };
  }

  let target = new Date(year, 11, 25, 0, 0, 0, 0);
  if (now.getTime() > target.getTime()) {
    target = new Date(year + 1, 11, 25, 0, 0, 0, 0);
  }

  const diffSec = Math.max(
    0,
    Math.floor((target.getTime() - now.getTime()) / 1000)
  );
  const days = Math.floor(diffSec / 86400);
  const hours = Math.floor((diffSec % 86400) / 3600);
  const minutes = Math.floor((diffSec % 3600) / 60);
  const seconds = diffSec % 60;

  return { days, hours, minutes, seconds, isChristmasDay: false };
}
