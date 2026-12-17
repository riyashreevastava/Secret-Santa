import { useEffect, useState } from "react";
import {
  Bell,
  CalendarCheck,
  CheckCircle2,
  Gift,
  PlusCircle,
  Sparkles,
  UserPlus,
} from "lucide-react";
import { Link } from "react-router-dom";
import { PageHeader } from "../components/PageHeader";
import { SectionCard } from "../components/SectionCard";
import { ExchangeCard } from "../components/events/ExchangeCard";
import { AlertBanner } from "../components/ui/AlertBanner";
import { useAuth } from "../context/AuthContext";
import { eventService } from "../services/eventService";
import type { DashboardSummary, ExchangeEvent } from "../types/event";

type BucketFilter = "all" | "active" | "upcoming" | "completed";

/**
 * Authenticated SantaSync Dashboard displaying active, upcoming, and completed exchanges,
 * countdowns, notifications, and event statuses.
 */
export function DashboardPage() {
  const { user } = useAuth();
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [filter, setFilter] = useState<BucketFilter>("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    async function load() {
      if (!user) {
        return;
      }
      setLoading(true);
      setError("");
      try {
        const data = await eventService.getDashboard(user);
        if (!cancelled) {
          setSummary(data);
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : "Could not load your exchanges."
          );
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [user]);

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

      {error && <AlertBanner variant="error" message={error} />}

      {loading ? (
        <div className="grid gap-4 sm:grid-cols-3">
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
            <SectionCard
              title={`Notifications (${summary.notifications.length})`}
              icon={<Bell className="h-5 w-5" />}
            >
              {summary.notifications.length === 0 ? (
                <p className="text-sm text-forest/75">
                  No new exchange notifications right now.
                </p>
              ) : (
                <ul className="divide-y divide-gold/25">
                  {summary.notifications.map((notif) => (
                    <li
                      key={notif.id}
                      className="flex flex-col justify-between gap-2 py-2.5 text-sm sm:flex-row sm:items-center"
                    >
                      <div className="flex items-start gap-2.5">
                        <Gift className="mt-0.5 h-4 w-4 shrink-0 text-burgundy" />
                        <span className="text-forest">{notif.message}</span>
                      </div>
                      <Link
                        to={`/exchanges/${notif.eventId}`}
                        className="shrink-0 text-xs font-semibold text-burgundy hover:underline"
                      >
                        Open exchange
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </SectionCard>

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
