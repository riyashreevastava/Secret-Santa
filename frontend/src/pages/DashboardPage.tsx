import { useCallback, useEffect, useState } from "react";
import {
  Bell,
  CalendarCheck,
  CheckCheck,
  CheckCircle2,
  Gift,
  PlusCircle,
  RefreshCw,
  Sparkles,
  UserPlus,
  X,
} from "lucide-react";
import { Link } from "react-router-dom";
import { PageHeader } from "../components/PageHeader";
import { SectionCard } from "../components/SectionCard";
import { ChristmasCountdown } from "../components/events/ChristmasCountdown";
import { ExchangeCard } from "../components/events/ExchangeCard";
import { AlertBanner } from "../components/ui/AlertBanner";
import { useAuth } from "../context/AuthContext";
import { eventService } from "../services/eventService";
import type {
  DashboardNotification,
  DashboardSummary,
  ExchangeEvent,
} from "../types/event";

type BucketFilter = "all" | "active" | "upcoming" | "completed";
const DISMISSED_NOTIFS_KEY = "santasync_dismissed_notifs_v1";

function loadDismissedIds(): Set<string> {
  try {
    const raw = localStorage.getItem(DISMISSED_NOTIFS_KEY);
    if (!raw) {
      return new Set();
    }
    const parsed = JSON.parse(raw) as string[];
    return new Set(Array.isArray(parsed) ? parsed : []);
  } catch {
    return new Set();
  }
}

function getNotificationTarget(notif: DashboardNotification): {
  to: string;
  label: string;
} {
  if (
    notif.type === "reassignment" ||
    notif.type === "message" ||
    notif.type === "gift_status"
  ) {
    return { to: `/exchanges/${notif.eventId}/reveal`, label: "Open reveal" };
  }
  return { to: `/exchanges/${notif.eventId}`, label: "Open exchange" };
}

/**
 * Authenticated SantaSync Dashboard displaying active, upcoming, and completed exchanges,
 * countdowns, notifications, and event statuses.
 */
export function DashboardPage() {
  const { user } = useAuth();
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [filter, setFilter] = useState<BucketFilter>("all");
  const [dismissedIds, setDismissedIds] = useState<Set<string>>(() =>
    loadDismissedIds()
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadDashboard = useCallback(async () => {
    if (!user) {
      return;
    }
    setLoading(true);
    setError("");
    try {
      const data = await eventService.getDashboard(user);
      setSummary(data);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not load your exchanges."
      );
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  function dismissNotifications(ids: string[]) {
    setDismissedIds((prev) => {
      const next = new Set(prev);
      for (const id of ids) {
        next.add(id);
      }
      try {
        localStorage.setItem(DISMISSED_NOTIFS_KEY, JSON.stringify([...next]));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }

  const sections: {
    key: Exclude<BucketFilter, "all">;
    title: string;
    emptyText: string;
    items: ExchangeEvent[];
  }[] = summary
    ? [
        {
          key: "active",
          title: "Active Exchanges",
          emptyText: "No active exchanges right now.",
          items: summary.active,
        },
        {
          key: "upcoming",
          title: "Upcoming & Open Exchanges",
          emptyText: "No upcoming exchanges scheduled yet.",
          items: summary.upcoming,
        },
        {
          key: "completed",
          title: "Completed Exchanges",
          emptyText: "Completed exchanges will be archived here.",
          items: summary.completed,
        },
      ]
    : [];

  const visibleSections = sections.filter(
    (section) => filter === "all" || filter === section.key
  );

  return (
    <div className="space-y-8">
      <PageHeader
        badge={
          eventService.isUsingRemoteApi()
            ? "AWS API Connected"
            : "Local Demo Persistence"
        }
        title={`Welcome, ${user?.name || "Santa"}`}
        description="Track active, upcoming, and completed Secret Santa exchanges, countdowns, and event notifications."
        actions={
          <div className="flex flex-wrap gap-2.5">
            <Link
              to="/exchanges/join"
              className="inline-flex items-center gap-1.5 rounded-xl border border-forest/30 bg-cream-100 px-4 py-2 text-sm font-semibold text-forest hover:bg-cream-200"
            >
              <UserPlus className="h-4 w-4 text-burgundy" />
              <span>Join Exchange</span>
            </Link>
            <Link
              to="/exchanges/create"
              className="inline-flex items-center gap-1.5 rounded-xl bg-burgundy px-4 py-2 text-sm font-semibold text-cream hover:bg-burgundy-700"
            >
              <PlusCircle className="h-4 w-4 text-gold" />
              <span>Create Exchange</span>
            </Link>
          </div>
        }
      />

      {error && (
        <div className="space-y-2">
          <AlertBanner variant="error" message={error} />
          <button
            type="button"
            onClick={() => void loadDashboard()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-forest/30 bg-cream-100 px-3.5 py-2 text-xs font-semibold text-forest hover:bg-cream-200"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Retry</span>
          </button>
        </div>
      )}

      <ChristmasCountdown />

      {loading ? (
        <div
          role="status"
          aria-live="polite"
          aria-label="Loading dashboard exchanges"
          className="grid gap-4 sm:grid-cols-3"
        >
          {[1, 2, 3].map((idx) => (
            <div
              key={idx}
              className="h-28 animate-pulse rounded-2xl border border-gold/30 bg-cream-100"
            />
          ))}
        </div>
      ) : (
        summary && (
          <>
            {/* Summary Metrics */}
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="rounded-2xl border border-gold/40 bg-forest p-5 text-cream shadow-sm">
                <div className="flex items-center justify-between text-xs uppercase tracking-wider text-gold">
                  <span>Active Exchanges</span>
                  <Sparkles className="h-4 w-4" />
                </div>
                <p className="mt-2 text-3xl font-bold">{summary.active.length}</p>
              </div>
              <div className="rounded-2xl border border-gold/40 bg-cream-100 p-5 text-forest shadow-sm">
                <div className="flex items-center justify-between text-xs uppercase tracking-wider text-burgundy">
                  <span>Upcoming</span>
                  <CalendarCheck className="h-4 w-4" />
                </div>
                <p className="mt-2 text-3xl font-bold">
                  {summary.upcoming.length}
                </p>
              </div>
              <div className="rounded-2xl border border-gold/40 bg-cream-100 p-5 text-forest shadow-sm">
                <div className="flex items-center justify-between text-xs uppercase tracking-wider text-forest/70">
                  <span>Completed</span>
                  <CheckCircle2 className="h-4 w-4 text-forest" />
                </div>
                <p className="mt-2 text-3xl font-bold">
                  {summary.completed.length}
                </p>
              </div>
            </div>

            {/* Notifications */}
            {(() => {
              const visibleNotifs = summary.notifications.filter(
                (n) => !dismissedIds.has(n.id)
              );
              return (
                <SectionCard
                  title={`In-App Notifications (${visibleNotifs.length})`}
                  icon={<Bell className="h-5 w-5" />}
                >
                  {visibleNotifs.length === 0 ? (
                    <p className="text-sm text-forest/75">
                      You&apos;re all caught up! Important updates for
                      reassignments, anonymous messages, gift tracking, and
                      deadlines appear here.
                    </p>
                  ) : (
                    <div className="space-y-3">
                      <div className="flex justify-end">
                        <button
                          type="button"
                          onClick={() =>
                            dismissNotifications(visibleNotifs.map((n) => n.id))
                          }
                          className="inline-flex items-center gap-1 rounded-lg border border-gold/40 bg-cream px-2.5 py-1 text-xs font-semibold text-forest hover:bg-cream-200"
                        >
                          <CheckCheck className="h-3.5 w-3.5 text-forest" />
                          <span>Mark all read</span>
                        </button>
                      </div>
                      <ul className="divide-y divide-gold/25">
                        {visibleNotifs.map((notif) => {
                          const target = getNotificationTarget(notif);
                          return (
                            <li
                              key={notif.id}
                              className="flex flex-col justify-between gap-2 py-2.5 text-sm sm:flex-row sm:items-center"
                            >
                              <div className="flex items-start gap-2.5">
                                <Gift className="mt-0.5 h-4 w-4 shrink-0 text-burgundy" />
                                <span className="text-forest">
                                  {notif.message}
                                </span>
                              </div>
                              <div className="flex shrink-0 items-center gap-3">
                                <Link
                                  to={target.to}
                                  className="text-xs font-semibold text-burgundy hover:underline"
                                >
                                  {target.label}
                                </Link>
                                <button
                                  type="button"
                                  onClick={() => dismissNotifications([notif.id])}
                                  aria-label={`Dismiss notification: ${notif.message}`}
                                  className="rounded p-1 text-forest/50 hover:bg-cream-200 hover:text-forest"
                                >
                                  <X className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  )}
                </SectionCard>
              );
            })()}

            {/* Filter Pills */}
            <div className="flex flex-wrap items-center gap-2">
              {(
                [
                  { id: "all", label: "All Exchanges" },
                  { id: "active", label: `Active (${summary.active.length})` },
                  {
                    id: "upcoming",
                    label: `Upcoming (${summary.upcoming.length})`,
                  },
                  {
                    id: "completed",
                    label: `Completed (${summary.completed.length})`,
                  },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilter(tab.id)}
                  className={[
                    "rounded-full border px-4 py-1.5 text-xs font-semibold transition-colors",
                    filter === tab.id
                      ? "border-forest bg-forest text-gold"
                      : "border-gold/40 bg-cream-100 text-forest hover:bg-cream-200",
                  ].join(" ")}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* Exchange Buckets */}
            <div className="space-y-8">
              {visibleSections.map((section) => (
                <section key={section.key} className="space-y-4">
                  <h2 className="text-xl font-bold text-forest">
                    {section.title}
                  </h2>
                  {section.items.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-gold/50 bg-cream-100 p-6 text-center text-sm text-forest/75">
                      {section.emptyText}
                    </div>
                  ) : (
                    <div className="grid gap-5 md:grid-cols-2">
                      {section.items.map((exchange) => (
                        <ExchangeCard
                          key={exchange.eventId}
                          exchange={exchange}
                        />
                      ))}
                    </div>
                  )}
                </section>
              ))}
            </div>
          </>
        )
      )}
    </div>
  );
}
