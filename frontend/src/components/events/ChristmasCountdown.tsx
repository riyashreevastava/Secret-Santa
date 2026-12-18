import { useEffect, useState } from "react";
import { Snowflake, Sparkles } from "lucide-react";
import {
  getNextChristmasCountdown,
  type ChristmasCountdownParts,
} from "../../utils/eventFormatters";

/**
 * Accessible live Christmas countdown timer with festive forest-and-gold styling.
 */
export function ChristmasCountdown() {
  const [parts, setParts] = useState<ChristmasCountdownParts>(() =>
    getNextChristmasCountdown()
  );

  useEffect(() => {
    const intervalId = window.setInterval(() => {
      setParts(getNextChristmasCountdown());
    }, 1000);
    return () => window.clearInterval(intervalId);
  }, []);

  const units = [
    { label: "Days", value: parts.days },
    { label: "Hours", value: parts.hours },
    { label: "Mins", value: parts.minutes },
    { label: "Secs", value: parts.seconds },
  ];

  return (
    <section
      aria-label={
        parts.isChristmasDay
          ? "Christmas Day is today"
          : `Christmas countdown: ${parts.days} days and ${parts.hours} hours remaining`
      }
      className="relative overflow-hidden rounded-2xl border border-gold/40 bg-forest px-5 py-4 text-cream shadow-sm"
    >
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div className="flex items-center gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-burgundy text-gold ring-1 ring-gold/50">
            <Snowflake className="animate-float-gentle h-5 w-5" />
          </span>
          <div>
            <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-gold">
              <Sparkles className="animate-twinkle h-3.5 w-3.5" />
              Christmas Countdown
            </p>
            <h2 className="text-base font-bold text-cream sm:text-lg">
              {parts.isChristmasDay
                ? "Merry Christmas! Happy Gift Exchange Day!"
                : "Time until Christmas Day"}
            </h2>
          </div>
        </div>

        {!parts.isChristmasDay && (
          <div className="grid grid-cols-4 gap-2 sm:gap-3" aria-hidden="true">
            {units.map((unit) => (
              <div
                key={unit.label}
                className="min-w-[58px] rounded-xl border border-gold/35 bg-forest-950/80 px-2.5 py-2 text-center"
              >
                <p className="font-mono text-lg font-bold tabular-nums text-gold sm:text-xl">
                  {String(unit.value).padStart(2, "0")}
                </p>
                <p className="text-[10px] font-medium uppercase tracking-wider text-cream/75">
                  {unit.label}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
