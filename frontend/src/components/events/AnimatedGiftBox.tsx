import { useEffect, useState } from "react";
import { EyeOff, Gift, Sparkles } from "lucide-react";

interface AnimatedGiftBoxProps {
  recipientName: string;
  eventName: string;
  isRevealed: boolean;
  onReveal: () => void;
  onHide: () => void;
}

function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || !window.matchMedia) {
    return false;
  }
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/**
 * Interactive Christmas gift box that animates open (respecting reduced-motion)
 * to reveal only the signed-in user's assigned recipient.
 */
export function AnimatedGiftBox({
  recipientName,
  eventName,
  isRevealed,
  onReveal,
  onHide,
}: AnimatedGiftBoxProps) {
  const [isOpening, setIsOpening] = useState(false);

  useEffect(() => {
    if (!isOpening) {
      return;
    }
    const delayMs = prefersReducedMotion() ? 0 : 480;
    const timer = window.setTimeout(() => {
      setIsOpening(false);
      onReveal();
    }, delayMs);
    return () => window.clearTimeout(timer);
  }, [isOpening, onReveal]);

  function handleTriggerOpen() {
    if (isRevealed || isOpening) {
      return;
    }
    if (prefersReducedMotion()) {
      onReveal();
      return;
    }
    setIsOpening(true);
  }

  return (
    <div className="relative overflow-hidden rounded-3xl border border-gold/50 bg-forest px-6 py-10 text-center text-cream shadow-xl sm:px-10 sm:py-12">
      {/* Subtle festive background stars */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden"
      >
        <Sparkles className="animate-twinkle absolute left-8 top-6 h-5 w-5 text-gold/40" />
        <Sparkles className="animate-twinkle absolute right-10 top-10 h-4 w-4 text-gold/35" />
        <Sparkles className="animate-twinkle absolute bottom-8 left-12 h-4 w-4 text-gold/30" />
      </div>

      {!isRevealed ? (
        <div className="relative mx-auto flex max-w-md flex-col items-center space-y-6">
          <p className="text-xs font-semibold uppercase tracking-widest text-gold">
            {eventName}
          </p>

          <button
            type="button"
            onClick={handleTriggerOpen}
            disabled={isOpening}
            aria-label="Open your Secret Santa gift box to reveal your assigned recipient"
            className={[
              "group relative mt-2 flex flex-col items-center focus:outline-none focus-visible:ring-2 focus-visible:ring-gold focus-visible:ring-offset-4 focus-visible:ring-offset-forest",
              !isOpening ? "animate-gift-wobble" : "",
            ].join(" ")}
          >
            {/* Bow */}
            <div
              className={[
                "gift-lid-transition relative z-20 flex items-center justify-center transition-all duration-500",
                isOpening
                  ? "-translate-y-7 -rotate-6 opacity-0"
                  : "group-hover:-translate-y-1",
              ].join(" ")}
            >
              <span className="h-5 w-8 -rotate-12 rounded-full border-4 border-gold bg-burgundy shadow-sm" />
              <span className="-ml-2 h-5 w-8 rotate-12 rounded-full border-4 border-gold bg-burgundy shadow-sm" />
            </div>

            {/* Box Lid */}
            <div
              className={[
                "gift-lid-transition relative z-10 h-8 w-44 rounded-t-xl border-2 border-gold bg-burgundy shadow-md transition-all duration-500",
                isOpening
                  ? "-translate-y-8 -rotate-6 opacity-0"
                  : "group-hover:-translate-y-1",
              ].join(" ")}
            >
              <div className="mx-auto h-full w-7 bg-gold/90" />
            </div>

            {/* Box Body */}
            <div className="relative h-28 w-40 rounded-b-2xl border-2 border-t-0 border-gold bg-burgundy-900 shadow-2xl">
              <div className="mx-auto h-full w-7 bg-gold/90" />
              <div className="absolute inset-x-0 top-1/2 h-5 -translate-y-1/2 bg-gold/80" />
              <div className="absolute inset-0 flex items-center justify-center">
                <span className="flex h-11 w-11 items-center justify-center rounded-full border border-gold bg-forest text-gold shadow-md">
                  <Gift className="h-5 w-5" />
                </span>
              </div>
            </div>
          </button>

          <div className="space-y-3">
            <h2 className="text-2xl font-bold tracking-tight text-cream sm:text-3xl">
              Your Secret Santa Match is Ready!
            </h2>
            <p className="text-sm text-cream/80">
              Make sure no one is peeking over your shoulder, then unwrap your
              gift box.
            </p>
            <button
              type="button"
              onClick={handleTriggerOpen}
              disabled={isOpening}
              className="inline-flex items-center gap-2 rounded-xl bg-gold px-6 py-3 text-sm font-bold text-forest shadow-md transition-transform hover:-translate-y-0.5 hover:bg-gold-200 disabled:opacity-70"
            >
              <Gift className="h-4 w-4" />
              <span>
                {isOpening ? "Unwrapping Gift..." : "Unwrap Secret Santa Match"}
              </span>
            </button>
          </div>
        </div>
      ) : (
        <div className="animate-reveal-pop relative mx-auto max-w-lg space-y-5">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-gold/60 bg-burgundy text-gold shadow-lg">
            <Sparkles className="h-7 w-7" />
          </div>

          <div className="space-y-2">
            <p className="text-xs font-semibold uppercase tracking-widest text-gold">
              You are the Secret Santa for
            </p>
            <h2 className="text-3xl font-bold tracking-tight text-cream sm:text-4xl">
              {recipientName}
            </h2>
          </div>

          <p className="mx-auto max-w-md text-xs text-cream/75">
            Keep this match secret! Your own gift giver and all other
            participants&apos; assignments remain strictly confidential.
          </p>

          <button
            type="button"
            onClick={onHide}
            className="inline-flex items-center gap-1.5 rounded-xl border border-gold/50 bg-forest-800 px-4 py-2 text-xs font-semibold text-cream transition-colors hover:bg-forest-950"
          >
            <EyeOff className="h-3.5 w-3.5 text-gold" />
            <span>Hide Match (Re-wrap Box)</span>
          </button>
        </div>
      )}
    </div>
  );
}
