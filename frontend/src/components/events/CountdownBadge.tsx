import { Clock } from "lucide-react";
import { getCountdownLabel } from "../../utils/eventFormatters";

interface CountdownBadgeProps {
  targetDate: string;
  prefix?: string;
}

/**
 * Displays a compact countdown pill relative to the target date.
 */
export function CountdownBadge({ targetDate, prefix }: CountdownBadgeProps) {
  const countdown = getCountdownLabel(targetDate);

  return (
    <span
      className={[
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium",
        countdown.isPast
          ? "border-forest/20 bg-cream-200 text-forest/70"
          : "border-burgundy/25 bg-burgundy/10 text-burgundy",
      ].join(" ")}
    >
      <Clock className="h-3 w-3" />
      <span>
        {prefix ? `${prefix}: ` : ""}
        {countdown.label}
      </span>
    </span>
  );
}
