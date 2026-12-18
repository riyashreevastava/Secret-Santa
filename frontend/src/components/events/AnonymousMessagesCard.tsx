import { useState, type FormEvent } from "react";
import { Lock, MessageSquare, Send, ShieldCheck } from "lucide-react";
import type {
  AnonymousMessageThread,
  AnonymousThreadsResponse,
  MessageThreadRole,
} from "../../types/event";
import { SectionCard } from "../SectionCard";
import { AlertBanner } from "../ui/AlertBanner";

interface AnonymousMessagesCardProps {
  threads: AnonymousThreadsResponse | null;
  loading?: boolean;
  onSendMessage: (
    threadRole: MessageThreadRole,
    body: string
  ) => Promise<void>;
}

/**
 * Strictly isolated anonymous messaging between Secret Santa and assigned recipient.
 */
export function AnonymousMessagesCard({
  threads,
  loading = false,
  onSendMessage,
}: AnonymousMessagesCardProps) {
  const [selectedRole, setSelectedRole] =
    useState<MessageThreadRole>("as_giver");
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");

  if (loading) {
    return (
      <SectionCard
        title="Anonymous Secret Santa Messaging"
        icon={<MessageSquare className="h-5 w-5" />}
      >
        <div
          role="status"
          aria-live="polite"
          className="h-28 animate-pulse rounded-xl border border-gold/30 bg-cream"
        />
      </SectionCard>
    );
  }

  if (!threads) {
    return null;
  }

  if (threads.drawBlocked) {
    return (
      <SectionCard
        title="Anonymous Secret Santa Messaging"
        icon={<MessageSquare className="h-5 w-5" />}
      >
        <AlertBanner
          variant="info"
          message="Anonymous messaging is paused while the exchange draw requires organizer intervention."
        />
      </SectionCard>
    );
  }

  const hasGiverThread = Boolean(threads.asGiver);
  const hasRecipientThread = Boolean(threads.asRecipient);

  if (!hasGiverThread && !hasRecipientThread) {
    return (
      <SectionCard
        title="Anonymous Secret Santa Messaging"
        icon={<MessageSquare className="h-5 w-5" />}
      >
        <p className="text-sm text-forest/75">
          Anonymous messaging becomes available once the Secret Santa draw is
          generated.
        </p>
      </SectionCard>
    );
  }

  const effectiveRole: MessageThreadRole =
    selectedRole === "as_giver" && hasGiverThread
      ? "as_giver"
      : hasRecipientThread
        ? "as_recipient"
        : "as_giver";

  const activeThread: AnonymousMessageThread | null =
    effectiveRole === "as_giver" ? threads.asGiver : threads.asRecipient;

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!draft.trim()) {
      return;
    }
    setError("");
    setSending(true);
    try {
      await onSendMessage(effectiveRole, draft);
      setDraft("");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not send message."
      );
    } finally {
      setSending(false);
    }
  }

  return (
    <SectionCard
      title="Anonymous Secret Santa Messaging"
      icon={<MessageSquare className="h-5 w-5" />}
    >
      <div className="space-y-4">
        <div className="flex items-start gap-2 rounded-xl border border-gold/40 bg-forest px-3.5 py-2.5 text-xs text-cream">
          <Lock className="mt-0.5 h-4 w-4 shrink-0 text-gold" />
          <span>
            Privacy Protected: Ask gift questions or drop clues without
            revealing your identity. Your Secret Santa remains anonymous.
          </span>
        </div>

        <div
          className="flex flex-wrap gap-2"
          role="tablist"
          aria-label="Anonymous message threads"
        >
          {hasGiverThread && (
            <button
              type="button"
              role="tab"
              aria-selected={effectiveRole === "as_giver"}
              onClick={() => {
                setSelectedRole("as_giver");
                setError("");
              }}
              className={[
                "rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors",
                effectiveRole === "as_giver"
                  ? "bg-forest text-gold"
                  : "border border-gold/40 bg-cream text-forest hover:bg-cream-200",
              ].join(" ")}
            >
              Message Your Recipient ({threads.asGiver?.otherPartyLabel})
            </button>
          )}

          {hasRecipientThread && (
            <button
              type="button"
              role="tab"
              aria-selected={effectiveRole === "as_recipient"}
              onClick={() => {
                setSelectedRole("as_recipient");
                setError("");
              }}
              className={[
                "rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors",
                effectiveRole === "as_recipient"
                  ? "bg-burgundy text-cream"
                  : "border border-gold/40 bg-cream text-forest hover:bg-cream-200",
              ].join(" ")}
            >
              Message Your Secret Santa (Anonymous)
            </button>
          )}
        </div>

        {error && <AlertBanner variant="error" message={error} />}

        {activeThread && (
          <div className="space-y-3 rounded-2xl border border-gold/30 bg-cream p-4">
            <div className="flex items-center justify-between border-b border-gold/25 pb-2 text-xs">
              <span className="font-semibold text-forest">
                Thread: {activeThread.otherPartyLabel}
              </span>
              <span className="inline-flex items-center gap-1 text-forest/70">
                <ShieldCheck className="h-3.5 w-3.5 text-gold-600" />
                Encrypted &amp; Private
              </span>
            </div>

            {activeThread.messages.length === 0 ? (
              <p className="py-4 text-center text-xs text-forest/70">
                No messages yet. Say hello or ask a helpful gift question!
              </p>
            ) : (
              <ul className="max-h-64 space-y-2.5 overflow-y-auto pr-1">
                {activeThread.messages.map((msg) => (
                  <li
                    key={msg.messageId}
                    className={[
                      "rounded-xl border px-3.5 py-2.5 text-sm",
                      msg.isMine
                        ? "ml-6 border-forest/25 bg-forest text-cream"
                        : "mr-6 border-gold/40 bg-cream-100 text-forest",
                    ].join(" ")}
                  >
                    <div className="mb-1 flex items-center justify-between gap-2 text-[11px] opacity-80">
                      <span className="font-semibold">{msg.senderAlias}</span>
                      <span>
                        {new Date(msg.createdAt).toLocaleTimeString([], {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </span>
                    </div>
                    <p className="whitespace-pre-wrap break-words">{msg.body}</p>
                  </li>
                ))}
              </ul>
            )}

            <form
              onSubmit={handleSubmit}
              className="flex flex-col gap-2 pt-1 sm:flex-row"
            >
              <label htmlFor="anon-msg-input" className="sr-only">
                Write an anonymous message
              </label>
              <input
                id="anon-msg-input"
                type="text"
                maxLength={500}
                placeholder={
                  effectiveRole === "as_giver"
                    ? "Ask your recipient a hint (your name stays hidden)..."
                    : "Reply to your Secret Santa..."
                }
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                className="flex-1 rounded-xl border border-gold/50 bg-cream-100 px-3.5 py-2 text-sm text-forest placeholder:text-forest/45 focus:border-forest focus:outline-none focus:ring-2 focus:ring-gold/50"
              />
              <button
                type="submit"
                disabled={sending || !draft.trim()}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-burgundy px-4 py-2 text-sm font-semibold text-cream transition-colors hover:bg-burgundy-700 disabled:opacity-50"
              >
                <Send className="h-4 w-4 text-gold" />
                <span>{sending ? "Sending..." : "Send"}</span>
              </button>
            </form>
          </div>
        )}
      </div>
    </SectionCard>
  );
}
