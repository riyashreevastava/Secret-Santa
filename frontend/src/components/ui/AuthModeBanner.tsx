import { ShieldCheck, Sparkles } from "lucide-react";
import { useAuth } from "../../context/AuthContext";

/**
 * Displays whether authentication is using AWS Cognito or local demo mode.
 */
export function AuthModeBanner() {
  const { authMode } = useAuth();

  if (authMode === "cognito") {
    return (
      <div className="flex items-center gap-2 rounded-xl border border-forest/20 bg-forest/5 px-3 py-2 text-xs font-medium text-forest">
        <ShieldCheck className="h-4 w-4 shrink-0 text-forest" />
        <span>AWS Cognito Authentication Active</span>
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-gold/60 bg-gold/15 px-3.5 py-2.5 text-xs text-forest">
      <div className="flex items-center gap-2 font-semibold text-burgundy-900">
        <Sparkles className="h-4 w-4 shrink-0 text-gold-600" />
        <span>Local Demo Authentication (Cognito not configured)</span>
      </div>
      <p className="mt-1 text-forest/80">
        Sessions and verification codes are simulated locally in your browser
        until Cognito User Pool environment variables are set.
      </p>
    </div>
  );
}
