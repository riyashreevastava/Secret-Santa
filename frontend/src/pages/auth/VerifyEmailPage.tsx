import { useState, type FormEvent } from "react";
import { CheckCircle2, KeyRound, Mail, RefreshCw } from "lucide-react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { AlertBanner } from "../../components/ui/AlertBanner";
import { AuthModeBanner } from "../../components/ui/AuthModeBanner";
import { FormField } from "../../components/ui/FormField";
import { useAuth } from "../../context/AuthContext";

interface VerifyLocationState {
  email?: string;
  notice?: string;
  demoCode?: string;
}

/**
 * Email verification page confirming Cognito or local demo registration codes.
 */
export function VerifyEmailPage() {
  const { verifyEmail, resendCode } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const state = (location.state as VerifyLocationState | null) ?? null;

  const [email, setEmail] = useState(state?.email || "");
  const [code, setCode] = useState("");
  const [notice, setNotice] = useState(state?.notice || "");
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleVerify(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setNotice("");
    setIsSubmitting(true);

    try {
      await verifyEmail(email, code);
      navigate("/login", {
        replace: true,
        state: {
          email,
          notice: "Email verified! You can now sign in to SantaSync.",
        },
      });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Verification failed. Check your code."
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleResend() {
    setError("");
    setNotice("");
    if (!email.trim()) {
      setError("Enter your email address first to resend the code.");
      return;
    }

    try {
      const result = await resendCode(email);
      setNotice(
        result.demoCode
          ? `Local demo verification code: ${result.demoCode}`
          : "A new verification code has been sent to your email."
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not resend verification code."
      );
    }
  }

  return (
    <div className="space-y-5">
      <div className="space-y-1 text-center">
        <h1 className="text-2xl font-bold text-forest">Verify your email</h1>
        <p className="text-sm text-forest/75">
          Enter the 6-digit confirmation code sent to your email address.
        </p>
      </div>

      <AuthModeBanner />

      {notice && <AlertBanner variant="info" message={notice} />}
      {error && <AlertBanner variant="error" message={error} />}

      <form onSubmit={handleVerify} className="space-y-4">
        <FormField
          id="verify-email"
          label="Email address"
          type="email"
          required
          placeholder="you@example.com"
          icon={<Mail className="h-4 w-4" />}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />

        <FormField
          id="verify-code"
          label="Verification code"
          type="text"
          required
          inputMode="numeric"
          placeholder="123456"
          icon={<KeyRound className="h-4 w-4" />}
          value={code}
          onChange={(e) => setCode(e.target.value)}
        />

        <button
          type="submit"
          disabled={isSubmitting}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-burgundy px-4 py-2.5 text-sm font-semibold text-cream shadow-sm transition-colors hover:bg-burgundy-700 disabled:opacity-60"
        >
          <CheckCircle2 className="h-4 w-4 text-gold" />
          <span>{isSubmitting ? "Verifying..." : "Verify Email"}</span>
        </button>
      </form>

      <div className="flex items-center justify-between text-xs">
        <button
          type="button"
          onClick={handleResend}
          className="inline-flex items-center gap-1.5 font-semibold text-forest hover:text-burgundy"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Resend code
        </button>
        <Link to="/login" className="font-semibold text-burgundy hover:underline">
          Back to Sign In
        </Link>
      </div>
    </div>
  );
}
