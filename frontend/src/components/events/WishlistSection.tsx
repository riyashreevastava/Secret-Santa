import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import {
  Edit3,
  ExternalLink,
  Gift,
  Heart,
  Lock,
  Plus,
  Save,
  Tag,
  ThumbsDown,
  Trash2,
  X,
} from "lucide-react";
import type {
  CurrencyCode,
  PrivateWishlist,
  WishlistCategory,
  WishlistItem,
  WishlistItemInput,
  WishlistPreferencesInput,
} from "../../types/event";
import { formatCurrency } from "../../utils/eventFormatters";
import { SectionCard } from "../SectionCard";
import { AlertBanner } from "../ui/AlertBanner";
import { FormField } from "../ui/FormField";

interface WishlistSectionProps {
  wishlist: PrivateWishlist;
  currency: CurrencyCode;
  maxBudget?: number;
  readOnly?: boolean;
  title?: string;
  onSavePreferences?: (input: WishlistPreferencesInput) => Promise<void>;
  onAddItem?: (input: WishlistItemInput) => Promise<void>;
  onUpdateItem?: (itemId: string, input: WishlistItemInput) => Promise<void>;
  onDeleteItem?: (itemId: string) => Promise<void>;
}

const CATEGORIES: WishlistCategory[] = [
  "Electronics",
  "Books & Media",
  "Fashion & Accessories",
  "Home & Living",
  "Hobbies & Crafts",
  "Food & Beverages",
  "Experiences",
  "Other",
];

function parseCommaList(raw: string): string[] {
  return raw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

/**
 * Reusable private wishlist viewer and editor supporting gift items and preference tags.
 */
export function WishlistSection({
  wishlist,
  currency,
  maxBudget,
  readOnly = false,
  title,
  onSavePreferences,
  onAddItem,
  onUpdateItem,
  onDeleteItem,
}: WishlistSectionProps) {
  const [giftName, setGiftName] = useState("");
  const [category, setCategory] = useState<WishlistCategory>("Other");
  const [estimatedPrice, setEstimatedPrice] = useState("");
  const [productLink, setProductLink] = useState("");
  const [editingItemId, setEditingItemId] = useState<string | null>(null);

  const [hobbiesText, setHobbiesText] = useState(wishlist.hobbies.join(", "));
  const [interestsText, setInterestsText] = useState(
    wishlist.interests.join(", ")
  );
  const [brandsText, setBrandsText] = useState(
    wishlist.preferredBrands.join(", ")
  );
  const [dislikesText, setDislikesText] = useState(wishlist.dislikes.join(", "));

  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{
    variant: "success" | "error";
    message: string;
  } | null>(null);

  useEffect(() => {
    setHobbiesText(wishlist.hobbies.join(", "));
    setInterestsText(wishlist.interests.join(", "));
    setBrandsText(wishlist.preferredBrands.join(", "));
    setDislikesText(wishlist.dislikes.join(", "));
  }, [wishlist]);

  function resetItemForm() {
    setGiftName("");
    setCategory("Other");
    setEstimatedPrice("");
    setProductLink("");
    setEditingItemId(null);
  }

  function startEdit(item: WishlistItem) {
    setEditingItemId(item.itemId);
    setGiftName(item.giftName);
    setCategory(item.category);
    setEstimatedPrice(String(item.estimatedPrice));
    setProductLink(item.productLink || "");
    setFeedback(null);
  }

  async function handleItemSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (readOnly) {
      return;
    }
    setFeedback(null);
    setBusy(true);
    const payload: WishlistItemInput = {
      giftName,
      category,
      estimatedPrice: Number(estimatedPrice || 0),
      productLink,
    };

    try {
      if (editingItemId && onUpdateItem) {
        await onUpdateItem(editingItemId, payload);
        setFeedback({ variant: "success", message: "Wishlist item updated." });
      } else if (onAddItem) {
        await onAddItem(payload);
        setFeedback({
          variant: "success",
          message: "Gift idea added to your wishlist.",
        });
      }
      resetItemForm();
    } catch (err) {
      setFeedback({
        variant: "error",
        message: err instanceof Error ? err.message : "Could not save item.",
      });
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete(itemId: string) {
    if (readOnly || !onDeleteItem) {
      return;
    }
    setFeedback(null);
    setBusy(true);
    try {
      await onDeleteItem(itemId);
      if (editingItemId === itemId) {
        resetItemForm();
      }
      setFeedback({ variant: "success", message: "Wishlist item deleted." });
    } catch (err) {
      setFeedback({
        variant: "error",
        message: err instanceof Error ? err.message : "Could not delete item.",
      });
    } finally {
      setBusy(false);
    }
  }

  async function handlePreferencesSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (readOnly || !onSavePreferences) {
      return;
    }
    setFeedback(null);
    setBusy(true);
    try {
      await onSavePreferences({
        hobbies: parseCommaList(hobbiesText),
        interests: parseCommaList(interestsText),
        preferredBrands: parseCommaList(brandsText),
        dislikes: parseCommaList(dislikesText),
      });
      setFeedback({
        variant: "success",
        message: "Gift preferences saved.",
      });
    } catch (err) {
      setFeedback({
        variant: "error",
        message:
          err instanceof Error ? err.message : "Could not save preferences.",
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2.5 rounded-xl border border-gold/50 bg-forest px-4 py-3 text-xs text-cream">
        <Lock className="h-4 w-4 shrink-0 text-gold" />
        <span>
          {readOnly
            ? "Confidential View: Only you (as the assigned Secret Santa) and the recipient can view this wishlist."
            : "Private Wishlist: Accessible only to you and your assigned Secret Santa. Exchange organizers cannot view unassigned wishlists."}
        </span>
      </div>

      {feedback && (
        <AlertBanner variant={feedback.variant} message={feedback.message} />
      )}

      {/* Gift Items */}
      <SectionCard
        title={title || `Gift Ideas (${wishlist.items.length})`}
        icon={<Gift className="h-5 w-5" />}
      >
        <div className="space-y-5">
          {!readOnly && (
            <form
              onSubmit={handleItemSubmit}
              className="space-y-4 rounded-xl border border-gold/30 bg-cream p-4"
            >
              <div className="flex items-center justify-between">
                <p className="text-sm font-semibold text-forest">
                  {editingItemId ? "Edit Gift Idea" : "Add Gift Idea"}
                </p>
                {editingItemId && (
                  <button
                    type="button"
                    onClick={resetItemForm}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-burgundy hover:underline"
                  >
                    <X className="h-3.5 w-3.5" />
                    Cancel edit
                  </button>
                )}
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <FormField
                  id="witem-name"
                  label="Gift Name"
                  required
                  placeholder="e.g., Pour-over coffee kettle"
                  value={giftName}
                  onChange={(e) => setGiftName(e.target.value)}
                />

                <div className="space-y-1.5">
                  <label
                    htmlFor="witem-category"
                    className="block text-sm font-medium text-forest"
                  >
                    Category
                  </label>
                  <select
                    id="witem-category"
                    value={category}
                    onChange={(e) =>
                      setCategory(e.target.value as WishlistCategory)
                    }
                    className="w-full rounded-xl border border-gold/50 bg-cream-100 px-3.5 py-2.5 text-sm text-forest focus:border-forest focus:outline-none focus:ring-2 focus:ring-gold/50"
                  >
                    {CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <FormField
                  id="witem-price"
                  label={`Estimated Price (${currency})`}
                  type="number"
                  min={0}
                  step="any"
                  required
                  placeholder="e.g., 1200"
                  hint={
                    maxBudget !== undefined
                      ? `Exchange max budget: ${formatCurrency(maxBudget, currency)}`
                      : undefined
                  }
                  value={estimatedPrice}
                  onChange={(e) => setEstimatedPrice(e.target.value)}
                />

                <FormField
                  id="witem-link"
                  label="Product Link (Optional)"
                  type="url"
                  placeholder="https://example.com/product"
                  value={productLink}
                  onChange={(e) => setProductLink(e.target.value)}
                />
              </div>

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={busy}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-burgundy px-4 py-2 text-sm font-semibold text-cream hover:bg-burgundy-700 disabled:opacity-60"
                >
                  {editingItemId ? (
                    <>
                      <Save className="h-4 w-4 text-gold" />
                      <span>Update Item</span>
                    </>
                  ) : (
                    <>
                      <Plus className="h-4 w-4 text-gold" />
                      <span>Add to Wishlist</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          )}

          {wishlist.items.length === 0 ? (
            <p className="rounded-xl border border-dashed border-gold/50 bg-cream p-6 text-center text-sm text-forest/75">
              {readOnly
                ? "Your assigned recipient has not added specific gift items yet. Check their hobbies and interests below!"
                : "No gift ideas added yet. Add your first item above."}
            </p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {wishlist.items.map((item) => {
                const overBudget =
                  maxBudget !== undefined && item.estimatedPrice > maxBudget;
                return (
                  <div
                    key={item.itemId}
                    className="flex flex-col justify-between rounded-xl border border-gold/35 bg-cream p-4"
                  >
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="font-semibold text-forest">
                          {item.giftName}
                        </h3>
                        <span className="shrink-0 rounded-full border border-gold/40 bg-cream-100 px-2.5 py-0.5 text-xs font-semibold text-forest">
                          {formatCurrency(item.estimatedPrice, currency)}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="rounded-md bg-forest/10 px-2 py-0.5 font-medium text-forest">
                          {item.category}
                        </span>
                        {overBudget && (
                          <span className="rounded-md bg-burgundy/10 px-2 py-0.5 font-medium text-burgundy">
                            Above max budget
                          </span>
                        )}
                      </div>

                      {item.productLink && (
                        <a
                          href={item.productLink}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-semibold text-burgundy hover:underline"
                        >
                          <span>View product link</span>
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                    </div>

                    {!readOnly && (
                      <div className="mt-3 flex justify-end gap-2 border-t border-gold/25 pt-2.5">
                        <button
                          type="button"
                          onClick={() => startEdit(item)}
                          className="inline-flex items-center gap-1 rounded-lg border border-forest/25 px-2.5 py-1 text-xs font-semibold text-forest hover:bg-cream-200"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                          Edit
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleDelete(item.itemId)}
                          className="inline-flex items-center gap-1 rounded-lg border border-burgundy/30 bg-burgundy/10 px-2.5 py-1 text-xs font-semibold text-burgundy hover:bg-burgundy hover:text-cream disabled:opacity-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Delete
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </SectionCard>

      {/* Preferences & Dislikes */}
      <SectionCard
        title="Hobbies, Interests, Brands & Dislikes"
        icon={<Heart className="h-5 w-5" />}
      >
        {readOnly ? (
          <div className="grid gap-4 sm:grid-cols-2">
            <PreferenceDisplay
              label="Hobbies"
              values={wishlist.hobbies}
              icon={<Heart className="h-3.5 w-3.5 text-burgundy" />}
            />
            <PreferenceDisplay
              label="Interests"
              values={wishlist.interests}
              icon={<Tag className="h-3.5 w-3.5 text-forest" />}
            />
            <PreferenceDisplay
              label="Preferred Brands"
              values={wishlist.preferredBrands}
              icon={<Gift className="h-3.5 w-3.5 text-gold-600" />}
            />
            <PreferenceDisplay
              label="Dislikes / Avoid"
              values={wishlist.dislikes}
              icon={<ThumbsDown className="h-3.5 w-3.5 text-burgundy" />}
            />
          </div>
        ) : (
          <form onSubmit={handlePreferencesSubmit} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField
                id="pref-hobbies"
                label="Hobbies"
                placeholder="Pour-over coffee, Sketching, Cycling"
                hint="Separate multiple items with commas."
                value={hobbiesText}
                onChange={(e) => setHobbiesText(e.target.value)}
              />
              <FormField
                id="pref-interests"
                label="Interests"
                placeholder="Sci-fi books, Board games, Photography"
                hint="Separate multiple items with commas."
                value={interestsText}
                onChange={(e) => setInterestsText(e.target.value)}
              />
              <FormField
                id="pref-brands"
                label="Preferred Brands"
                placeholder="Blue Tokai, Muji, Keychron"
                hint="Separate multiple items with commas."
                value={brandsText}
                onChange={(e) => setBrandsText(e.target.value)}
              />
              <FormField
                id="pref-dislikes"
                label="Dislikes / Things to Avoid"
                placeholder="Strong perfumes, Wool, Spicy snacks"
                hint="Separate multiple items with commas."
                value={dislikesText}
                onChange={(e) => setDislikesText(e.target.value)}
              />
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={busy}
                className="inline-flex items-center gap-2 rounded-xl bg-forest px-4 py-2 text-sm font-semibold text-gold hover:bg-forest-800 disabled:opacity-60"
              >
                <Save className="h-4 w-4" />
                <span>Save Preferences</span>
              </button>
            </div>
          </form>
        )}
      </SectionCard>
    </div>
  );
}

function PreferenceDisplay({
  label,
  values,
  icon,
}: {
  label: string;
  values: string[];
  icon: ReactNode;
}) {
  return (
    <div className="rounded-xl border border-gold/30 bg-cream p-3.5">
      <p className="mb-2 inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-forest/70">
        {icon}
        {label}
      </p>
      {values.length === 0 ? (
        <p className="text-xs text-forest/60">None listed</p>
      ) : (
        <div className="flex flex-wrap gap-1.5">
          {values.map((val) => (
            <span
              key={val}
              className="rounded-full border border-gold/40 bg-cream-100 px-2.5 py-0.5 text-xs font-medium text-forest"
            >
              {val}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
