import { useCallback, useEffect, useState } from "react";
import { Gift, Lock, UserCheck } from "lucide-react";
import { Link } from "react-router-dom";
import { PageHeader } from "../components/PageHeader";
import { SectionCard } from "../components/SectionCard";
import { WishlistSection } from "../components/events/WishlistSection";
import { AlertBanner } from "../components/ui/AlertBanner";
import { useAuth } from "../context/AuthContext";
import { eventService } from "../services/eventService";
import type {
  ExchangeEvent,
  MyAssignmentResponse,
  PrivateWishlist,
  WishlistItemInput,
  WishlistPreferencesInput,
} from "../types/event";

/**
 * Private wishlist management page allowing users to edit their own wishlist
 * and (when matched) view their assigned recipient's wishlist.
 */
export function WishlistPage() {
  const { user } = useAuth();
  const [exchanges, setExchanges] = useState<ExchangeEvent[]>([]);
  const [selectedEventId, setSelectedEventId] = useState("");
  const [activeTab, setActiveTab] = useState<"mine" | "recipient">("mine");

  const [myWishlist, setMyWishlist] = useState<PrivateWishlist | null>(null);
  const [assignment, setAssignment] = useState<MyAssignmentResponse | null>(null);
  const [recipientWishlist, setRecipientWishlist] =
    useState<PrivateWishlist | null>(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    async function loadExchanges() {
      if (!user) {
        return;
      }
      setLoading(true);
      try {
        const dash = await eventService.getDashboard(user);
        const all = [...dash.active, ...dash.upcoming, ...dash.completed];
        if (!cancelled) {
          setExchanges(all);
          if (all.length > 0 && !selectedEventId) {
            setSelectedEventId(all[0].eventId);
          }
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error ? err.message : "Could not load exchanges."
          );
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }
    void loadExchanges();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  const loadWishlistData = useCallback(async () => {
    if (!user || !selectedEventId) {
      return;
    }
    setError("");
    try {
      const [mine, myAssignment] = await Promise.all([
        eventService.getMyWishlist(user, selectedEventId),
        eventService.getMyAssignment(user, selectedEventId),
      ]);
      setMyWishlist(mine);
      setAssignment(myAssignment);

      if (myAssignment.assigned && myAssignment.assignment) {
        const recWishlist = await eventService.getAuthorizedWishlist(
          user,
          selectedEventId,
          myAssignment.assignment.recipientId
        );
        setRecipientWishlist(recWishlist);
      } else {
        setRecipientWishlist(null);
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not load wishlist data."
      );
    }
  }, [user, selectedEventId]);

  useEffect(() => {
    void loadWishlistData();
  }, [loadWishlistData]);

  const selectedEvent = exchanges.find((e) => e.eventId === selectedEventId);

  async function handleSavePreferences(input: WishlistPreferencesInput) {
    if (!user || !selectedEventId) {
      return;
    }
    const updated = await eventService.updateWishlistPreferences(
      user,
      selectedEventId,
      input
    );
    setMyWishlist(updated);
  }

  async function handleAddItem(input: WishlistItemInput) {
    if (!user || !selectedEventId) {
      return;
    }
    const updated = await eventService.addWishlistItem(
      user,
      selectedEventId,
      input
    );
    setMyWishlist(updated);
  }

  async function handleUpdateItem(itemId: string, input: WishlistItemInput) {
    if (!user || !selectedEventId) {
      return;
    }
    const updated = await eventService.updateWishlistItem(
      user,
      selectedEventId,
      itemId,
      input
    );
    setMyWishlist(updated);
  }

  async function handleDeleteItem(itemId: string) {
    if (!user || !selectedEventId) {
      return;
    }
    const updated = await eventService.deleteWishlistItem(
      user,
      selectedEventId,
      itemId
    );
    setMyWishlist(updated);
  }

  return (
    <div className="space-y-6">
      <PageHeader
        badge="Private & Encrypted Access"
        title="Wishlist & Gift Preferences"
        description="Manage your gift ideas, hobbies, preferred brands, and dislikes. Only you and your assigned Secret Santa can view your wishlist."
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

      {error && <AlertBanner variant="error" message={error} />}

      {loading ? (
        <div className="h-40 animate-pulse rounded-2xl border border-gold/30 bg-cream-100" />
      ) : exchanges.length === 0 ? (
        <SectionCard title="No Exchanges Yet" icon={<Gift className="h-5 w-5" />}>
          <p className="mb-4 text-sm text-forest/80">
            Create or join a Secret Santa exchange to build your private wishlist.
          </p>
          <div className="flex gap-3">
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
      ) : (
        <>
          <div className="flex flex-col justify-between gap-4 rounded-2xl border border-gold/40 bg-cream-100 p-4 sm:flex-row sm:items-center">
            <div className="space-y-1">
              <label
                htmlFor="wishlist-exchange-select"
                className="block text-xs font-semibold uppercase tracking-wider text-forest/65"
              >
                Select Exchange
              </label>
              <select
                id="wishlist-exchange-select"
                value={selectedEventId}
                onChange={(e) => setSelectedEventId(e.target.value)}
                className="rounded-xl border border-gold/50 bg-cream px-3.5 py-2 text-sm font-semibold text-forest"
              >
                {exchanges.map((evt) => (
                  <option key={evt.eventId} value={evt.eventId}>
                    {evt.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setActiveTab("mine")}
                className={[
                  "inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold transition-colors",
                  activeTab === "mine"
                    ? "bg-forest text-gold"
                    : "border border-gold/40 bg-cream text-forest hover:bg-cream-200",
                ].join(" ")}
              >
                <Lock className="h-3.5 w-3.5" />
                My Private Wishlist
              </button>

              <button
                type="button"
                onClick={() => setActiveTab("recipient")}
                className={[
                  "inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold transition-colors",
                  activeTab === "recipient"
                    ? "bg-burgundy text-cream"
                    : "border border-gold/40 bg-cream text-forest hover:bg-cream-200",
                ].join(" ")}
              >
                <UserCheck className="h-3.5 w-3.5 text-gold" />
                {assignment?.assigned && assignment.assignment
                  ? `Recipient: ${assignment.assignment.recipientName}`
                  : "Assigned Recipient"}
              </button>
            </div>
          </div>

          {activeTab === "mine" && myWishlist && selectedEvent && (
            <WishlistSection
              wishlist={myWishlist}
              currency={selectedEvent.currency}
              maxBudget={selectedEvent.maxBudget}
              onSavePreferences={handleSavePreferences}
              onAddItem={handleAddItem}
              onUpdateItem={handleUpdateItem}
              onDeleteItem={handleDeleteItem}
            />
          )}

          {activeTab === "recipient" && selectedEvent && (
            <>
              {assignment?.drawBlocked ? (
                <AlertBanner
                  variant="error"
                  message={
                    assignment.drawBlockedReason ||
                    "This exchange's draw is paused pending organizer intervention."
                  }
                />
              ) : assignment?.assigned &&
                assignment.assignment &&
                recipientWishlist ? (
                <WishlistSection
                  wishlist={recipientWishlist}
                  currency={selectedEvent.currency}
                  maxBudget={selectedEvent.maxBudget}
                  readOnly
                  title={`${assignment.assignment.recipientName}'s Gift Ideas (${recipientWishlist.items.length})`}
                />
              ) : (
                <SectionCard
                  title="No Confidential Assignment Yet"
                  icon={<Lock className="h-5 w-5" />}
                >
                  <p className="text-sm text-forest/80">
                    You do not have an assigned recipient for this exchange yet.
                    Once Secret Santa matching runs, only your assigned
                    recipient&apos;s wishlist will appear here. Organizers cannot
                    access confidential assignments.
                  </p>
                </SectionCard>
              )}
            </>
          )}
        </>
      )}
    </div>
  );
}
