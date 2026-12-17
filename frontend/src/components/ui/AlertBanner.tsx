import { AlertCircle, CheckCircle2, Info } from "lucide-react";

type AlertVariant = "error" | "success" | "info";

interface AlertBannerProps {
  variant: AlertVariant;
  message: string;
}

const VARIANT_STYLES: Record<AlertVariant, string> = {
  error: "border-burgundy/40 bg-burgundy/10 text-burgundy-900",
  success: "border-forest/30 bg-forest/10 text-forest",
  info: "border-gold/50 bg-gold/15 text-forest",
};

/**
 * Reusable inline feedback alert for authentication and action forms.
 */
export function AlertBanner({ variant, message }: AlertBannerProps) {
  const Icon =
    variant === "error"
      ? AlertCircle
      : variant === "success"
        ? CheckCircle2
        : Info;

  return (
    <div
      role={variant === "error" ? "alert" : "status"}
      className={`flex items-start gap-2.5 rounded-xl border px-3.5 py-2.5 text-sm ${VARIANT_STYLES[variant]}`}
    >
      <Icon className="mt-0.5 h-4 w-4 shrink-0" />
      <span>{message}</span>
    </div>
  );
}
