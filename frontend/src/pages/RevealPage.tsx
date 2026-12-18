import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Gift,
  Lock,
  PackageCheck,
  RefreshCw,
  ShieldCheck,
  ShoppingBag,
  Truck,
  Wallet,
} from "lucide-react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { FestiveSnowfall } from "../components/FestiveSnowfall";
import { PageHeader } from "../components/PageHeader";
import { SectionCard } from "../components/SectionCard";
import { AnimatedGiftBox } from "../components/events/AnimatedGiftBox";
import { AnonymousMessagesCard } from "../components/events/AnonymousMessagesCard";
import { CountdownBadge } from "../components/events/CountdownBadge";
import { WishlistSection } from "../components/events/WishlistSection";
import { AlertBanner } from "../components/ui/AlertBanner";
import { useAuth } from "../context/AuthContext";
import { eventService } from "../services/eventService";
import type {
  AnonymousThreadsResponse,
  ExchangeEvent,
  GiftDeliveryStatus,
  MessageThreadRole,
  MyAssignmentRevealResponse,
} from "../types/event";

const DELIVERY_STEPS: {
  status: GiftDeliveryStatus;
  label: string;
}[] = [
  { status: "not_started", label: "Not Started" },
  { status: "purchased", label: "Purchased" },
  { status: "shipped", label: "Shipped / Wrapped" },
  { status: "delivered", label: "Delivered" },
];
import {
  formatBudgetRange,
  formatDisplayDate,
} from "../utils/eventFormatters";
import {
  clearSeenAssignment,
  hasAssignmentChanged,
  markAssignmentRevealed,
} from "../utils/revealState";

/**
 * Private Secret Santa Reveal page:
 * - Fetches only the authenticated user's assignment via GET /events/{eventId}/my-assignment
 * - Handles loading, no-assignment, changed-assignment, and error/unauthorized states
 * - Displays recipient name, authorized wishlist, interests, gift budget, and exchange date
 */
export function RevealPage() {
  const { eventId: routeEventId } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();

  const [exchanges, setExchanges] = useState<ExchangeEvent[]>([]);
  const [selectedEventId, setSelectedEventId] = useState(routeEventId || "");
  const [revealData, setRevealData] =
    useState<MyAssignmentRevealResponse | null>(null);
  const [threads, setThreads] = useState<AnonymousThreadsResponse | null>(null);
  const [isRevealed, setIsRevealed] = useState(false);
  const [assignmentChangedNotice, setAssignmentChangedNotice] = useState(false);

  const [loadingExchanges, setLoadingExchanges] = useState(true);
  const [loadingReveal, setLoadingReveal] = useState(false);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [updatingPurchase, setUpdatingPurchase] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (routeEventId) {
      setSelectedEventId(routeEventId);
    }
  }, [routeEventId]);

  useEffect(() => {
    let cancelled = false;
    async function loadUserExchanges() {
      if (!user) {
        return;
      }
      setLoadingExchanges(true);
      try {
        const summary = await eventService.getDashboard(user);
        const all = [
          ...summary.active,
          ...summary.upcoming,
          ...summary.completed,
        ];
        if (!cancelled) {
          setExchanges(all);
          if (!routeEventId && all.length > 0) {
            const preferred =
              all.find((e) => e.drawCompleted || e.status === "active") || all[0];
            setSelectedEventId(preferred.eventId);
          }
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
          setLoadingExchanges(false);
        }
      }
    }
    void loadUserExchanges();
    return () => {
      cancelled = true;
    };
  }, [user, routeEventId]);

  const loadReveal = useCallback(async () => {
    if (!user || !selectedEventId) {
      return;
    }
    setLoadingReveal(true);
    setLoadingMessages(true);
    setError("");
    setIsRevealed(false);
    setAssignmentChangedNotice(false);

    try {
      const [data, msgThreads] = await Promise.all([
        eventService.getMyReveal(user, selectedEventId),
        eventService.getAnonymousMessages(user, selectedEventId),
      ]);
      setRevealData(data);
      setThreads(msgThreads);

      if (!data.assigned || !data.assignment) {
        clearSeenAssignment(user.id, selectedEventId);
      } else if (
        hasAssignmentChanged(
          user.id,
          selectedEventId,
          data.assignment.assignmentVersion
        )
      ) {
        setAssignmentChangedNotice(true);
      }
    } catch (err) {
      setRevealData(null);
      setThreads(null);
      setError(
        err instanceof Error
          ? err.message
          : "You are not authorized to view this reveal."
      );
    } finally {
      setLoadingReveal(false);
      setLoadingMessages(false);
    }
  }, [user, selectedEventId]);

  useEffect(() => {
    void loadReveal();
  }, [loadReveal]);

  const handleRevealBox = useCallback(() => {
    setIsRevealed(true);
    if (user && selectedEventId && revealData?.assignment) {
      markAssignmentRevealed(
        user.id,
        selectedEventId,
        revealData.assignment.assignmentVersion
      );
      setAssignmentChangedNotice(false);
    }
  }, [user, selectedEventId, revealData]);

  const handleHideBox = useCallback(() => {
    setIsRevealed(false);
  }, []);

  async function handleDeliveryStatusChange(nextStatus: GiftDeliveryStatus) {
    if (!user || !selectedEventId || !revealData?.assignment) {
      return;
    }
    setUpdatingPurchase(true);
    setError("");
    try {
      const updated = await eventService.markGiftPurchased(
        user,
        selectedEventId,
        nextStatus
      );
      setRevealData((prev) =>
        prev && prev.assignment
          ? {
              ...prev,
              assignment: {
                ...prev.assignment,
                giftPurchased: updated.giftPurchased,
                giftDeliveryStatus: updated.giftDeliveryStatus,
              },
            }
          : prev
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not update gift delivery status."
      );
    } finally {
      setUpdatingPurchase(false);
    }
  }

  async function handleSendAnonymousMessage(
    threadRole: MessageThreadRole,
    body: string
  ) {
    if (!user || !selectedEventId) {
      return;
    }
    const updated = await eventService.sendAnonymousMessage(
      user,
      selectedEventId,
      threadRole,
      body
    );
    setThreads(updated);
  }

  return (
    <div className="space-y-6">
      <PageHeader
        badge="Private Match Reveal"
        title="Secret Santa Gift Reveal"
        description="Unwrap your private match to view only your assigned recipient, their wishlist, interests, budget, and exchange date."
        actions={
          selectedEventId ? (
            <Link
              to={`/exchanges/${selectedEventId}`}
              className="rounded-xl border border-gold/50 bg-cream-100 px-4 py-2 text-sm font-semibold text-forest hover:bg-cream-200"
            >
              Open Exchange
            </Link>
          ) : undefined
        }
      />

      {/* Exchange Selector when user has exchanges */}
      {!loadingExchanges && exchanges.length > 0 && (
        <div className="flex flex-col justify-between gap-3 rounded-2xl border border-gold/40 bg-cream-100 p-4 sm:flex-row sm:items-center">
          <div className="space-y-1">
            <label
              htmlFor="reveal-exchange-select"
              className="block text-xs font-semibold uppercase tracking-wider text-forest/65"
            >
              Select Exchange
            </label>
            <select
              id="reveal-exchange-select"
              value={selectedEventId}
              onChange={(e) => {
                const nextId = e.target.value;
                setSelectedEventId(nextId);
                if (routeEventId) {
                  navigate(`/exchanges/${nextId}/reveal`);
                }
              }}
              className="rounded-xl border border-gold/50 bg-cream px-3.5 py-2 text-sm font-semibold text-forest"
            >
              {exchanges.map((evt) => (
                <option key={evt.eventId} value={evt.eventId}>
                  {evt.name}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={() => void loadReveal()}
            disabled={loadingReveal}
            className="inline-flex items-center gap-1.5 self-start rounded-xl border border-forest/25 bg-cream px-3.5 py-2 text-xs font-semibold text-forest hover:bg-cream-200 disabled:opacity-60 sm:self-auto"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Check Assignment Status</span>
          </button>
        </div>
      )}

      {error && <AlertBanner variant="error" message={error} />}

      {/* Loading State */}
      {(loadingExchanges || loadingReveal) && (
        <div className="rounded-3xl border border-gold/40 bg-forest p-10 text-center text-cream">
          <div className="mx-auto mb-3 flex h-12 w-12 animate-pulse items-center justify-center rounded-2xl bg-burgundy text-gold">
            <Gift className="h-6 w-6" />
          </div>
          <p className="text-sm font-medium text-cream/85">
            Loading your confidential Secret Santa assignment...
          </p>
        </div>
      )}

      {/* No Exchanges Joined */}
      {!loadingExchanges && !loadingReveal && exchanges.length === 0 && !error && (
        <SectionCard title="No Exchanges Yet" icon={<Gift className="h-5 w-5" />}>
          <p className="mb-4 text-sm text-forest/80">
            Join or create an exchange to unlock your Secret Santa match reveal.
          </p>
          <div className="flex flex-wrap gap-3">
            <Link
              to="/exchanges/create"
              className="rounded-xl bg-burgundy px-4 py-2 text-sm font-semibold text-cream"
            >
              Create Exchange
            </Link>
            <Link
              to="/exchanges/join"
              className="rounded-xl border border-forest/30 px-4 py-2 text-sm font-semibold text-forest"
            >
              Join Exchange
            </Link>
          </div>
        </SectionCard>
      )}

      {/* Draw Blocked State (Intervention Required) */}
      {!loadingReveal && revealData && revealData.drawBlocked && (
        <div className="rounded-3xl border border-burgundy/40 bg-burgundy/10 p-8 text-center shadow-sm">
          <div className="mx-auto max-w-lg space-y-4">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-burgundy text-gold">
              <AlertTriangle className="h-6 w-6" />
            </div>
            <h2 className="text-xl font-bold text-burgundy-900">
              Draw Paused — Organizer Intervention Required
            </h2>
            <p className="text-sm text-forest/85">
              {revealData.drawBlockedReason ||
                "A participant withdrew and no valid automatic reassignment was possible under the current restrictions. Active assignment viewing is paused until the organizer resolves the constraint."}
            </p>
            <div className="flex flex-wrap justify-center gap-3 pt-2">
              <Link
                to={`/exchanges/${revealData.event.eventId}`}
                className="rounded-xl bg-forest px-4 py-2 text-sm font-semibold text-gold hover:bg-forest-800"
              >
                Open Exchange Room
              </Link>
            </div>
          </div>
        </div>
      )}

      {/* No Assignment Yet State */}
      {!loadingReveal &&
        revealData &&
        !revealData.drawBlocked &&
        !revealData.assigned && (
        <div className="relative overflow-hidden rounded-3xl border border-gold/40 bg-cream-100 p-8 text-center shadow-sm">
          <FestiveSnowfall />
          <div className="relative mx-auto max-w-md space-y-4">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-forest text-gold">
              <Lock className="h-6 w-6" />
            </div>
            <h2 className="text-xl font-bold text-forest">
              No Assignment Available Yet
            </h2>
            <p className="text-sm text-forest/80">
              Your Secret Santa draw for{" "}
              <span className="font-semibold">{revealData.event.name}</span> has
              not assigned a recipient to your account yet (the organizer may
              still be waiting to generate the draw, or your registration is
              withdrawn).
            </p>
            <div className="flex flex-wrap justify-center gap-3 pt-2">
              <Link
                to={`/exchanges/${revealData.event.eventId}`}
                className="rounded-xl bg-forest px-4 py-2 text-sm font-semibold text-gold hover:bg-forest-800"
              >
                View Exchange Room
              </Link>
              <Link
                to="/wishlist"
                className="rounded-xl border border-burgundy/40 bg-burgundy/10 px-4 py-2 text-sm font-semibold text-burgundy hover:bg-burgundy hover:text-cream"
              >
                Update My Wishlist
              </Link>
            </div>
          </div>
        </div>
      )}

      {/* Assignment Present */}
      {!loadingReveal &&
        revealData?.assigned &&
        revealData.assignment && (
          <div className="space-y-6">
            {assignmentChangedNotice && (
              <AlertBanner
                variant="info"
                message="Your Secret Santa assignment has been updated since your last visit. Unwrap the gift box below to view your current recipient."
              />
            )}

            <AnimatedGiftBox
              recipientName={revealData.assignment.recipientName}
              eventName={revealData.event.name}
              isRevealed={isRevealed}
              onReveal={handleRevealBox}
              onHide={handleHideBox}
            />

            {isRevealed && (
              <div className="animate-reveal-pop space-y-6">
                {/* Key Event Info: Budget & Exchange Date */}
                <div className="grid gap-4 sm:grid-cols-3">
                  <div className="rounded-2xl border border-gold/40 bg-cream-100 p-4 shadow-sm">
                    <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-burgundy">
                      <Wallet className="h-3.5 w-3.5" />
                      Gift Budget ({revealData.event.currency})
                    </p>
                    <p className="mt-1.5 text-lg font-bold text-forest">
                      {formatBudgetRange(
                        revealData.event.minBudget,
                        revealData.event.maxBudget,
                        revealData.event.currency
                      )}
                    </p>
                  </div>

                  <div className="rounded-2xl border border-gold/40 bg-cream-100 p-4 shadow-sm">
                    <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-burgundy">
                      <Calendar className="h-3.5 w-3.5" />
                      Exchange Date
                    </p>
                    <div className="mt-1.5 flex flex-wrap items-center gap-2">
                      <span className="text-lg font-bold text-forest">
                        {formatDisplayDate(revealData.event.eventDate)}
                      </span>
                      <CountdownBadge
                        targetDate={revealData.event.eventDate}
                        prefix="In"
                      />
                    </div>
                  </div>

                  <div className="rounded-2xl border border-gold/40 bg-cream-100 p-4 shadow-sm">
                    <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-forest">
                      <ShieldCheck className="h-3.5 w-3.5 text-gold-600" />
                      Gift Purchase &amp; Delivery
                    </p>
                    <p className="mt-1.5 text-xs leading-relaxed text-forest/80">
                      Track your gift progress. Marking it purchased or beyond
                      protects it during dropout reassignment.
                    </p>
                    <div
                      className="mt-3 grid grid-cols-2 gap-1.5"
                      role="group"
                      aria-label="Gift purchase and delivery status"
                    >
                      {DELIVERY_STEPS.map((step) => {
                        const currentStatus =
                          revealData.assignment?.giftDeliveryStatus ??
                          (revealData.assignment?.giftPurchased
                            ? "purchased"
                            : "not_started");
                        const active = currentStatus === step.status;
                        return (
                          <button
                            key={step.status}
                            type="button"
                            disabled={updatingPurchase}
                            aria-pressed={active}
                            onClick={() =>
                              void handleDeliveryStatusChange(step.status)
                            }
                            className={[
                              "inline-flex items-center justify-center gap-1 rounded-lg px-2 py-1.5 text-[11px] font-semibold transition-colors disabled:opacity-60",
                              active
                                ? "bg-forest text-gold shadow-xs"
                                : "border border-gold/45 bg-cream text-forest hover:bg-cream-200",
                            ].join(" ")}
                          >
                            {step.status === "purchased" && (
                              <ShoppingBag className="h-3 w-3" />
                            )}
                            {step.status === "shipped" && (
                              <Truck className="h-3 w-3" />
                            )}
                            {step.status === "delivered" && (
                              <PackageCheck className="h-3 w-3" />
                            )}
                            {step.status === "not_started" && (
                              <CheckCircle2 className="h-3 w-3 opacity-60" />
                            )}
                            <span>{step.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {revealData.incomingGiftStatus &&
                  revealData.incomingGiftStatus !== "not_started" && (
                    <div
                      role="status"
                      className="flex items-center gap-2.5 rounded-2xl border border-gold/40 bg-cream-100 px-4 py-3 text-xs text-forest"
                    >
                      <Truck className="h-4 w-4 shrink-0 text-burgundy" />
                      <span>
                        <strong>Your Incoming Gift Status:</strong> Your Secret
                        Santa (anonymous) marked your gift as{" "}
                        <span className="font-semibold text-burgundy">
                          {DELIVERY_STEPS.find(
                            (s) => s.status === revealData.incomingGiftStatus
                          )?.label || revealData.incomingGiftStatus}
                        </span>
                        .
                      </span>
                    </div>
                  )}

                {/* Authorized Recipient Wishlist & Interests */}
                {revealData.recipientWishlist && (
                  <WishlistSection
                    wishlist={revealData.recipientWishlist}
                    currency={revealData.event.currency}
                    maxBudget={revealData.event.maxBudget}
                    readOnly
                    title={`${revealData.assignment.recipientName}'s Authorized Wishlist (${revealData.recipientWishlist.items.length})`}
                  />
                )}

                <AnonymousMessagesCard
                  threads={threads}
                  loading={loadingMessages}
                  onSendMessage={handleSendAnonymousMessage}
                />
              </div>
            )}
          </div>
        )}

      {!loadingReveal &&
        revealData &&
        !revealData.drawBlocked &&
        (!revealData.assigned || !isRevealed) &&
        threads &&
        threads.asRecipient && (
          <AnonymousMessagesCard
            threads={threads}
            loading={loadingMessages}
            onSendMessage={handleSendAnonymousMessage}
          />
        )}
    </div>
  );
}
