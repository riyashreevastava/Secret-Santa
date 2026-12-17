import { useState, type FormEvent } from "react";
import { ArrowRight, KeyRound, Lock, Mail } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { AlertBanner } from "../../components/ui/AlertBanner";
import { AuthModeBanner } from "../../components/ui/AuthModeBanner";
import { FormField } from "../../components/ui/FormField";
import { useAuth } from "../../context/AuthContext";

/**
 * Two-step password recovery page for Cognito and local demo accounts.
 */
export function ForgotPasswordPage() {
  const { forgotPassword, confirmForgotPassword } = useAuth();
  const navigate = useNavigate();

  const [step, setStep] = useState<"request" | "confirm">("request");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleRequestCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setNotice("");
    setIsSubmitting(true);

    try {
      const result = await forgotPassword(email);
      setStep("confirm");
      setNotice(
        result.demoCode
          ? `Local demo reset code: ${result.demoCode}`
          : "Reset code sent! Check your email to set a new password."
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not send password reset code."
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleConfirmReset(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (newPassword.length < 8) {
      setError("New password must be at least 8 characters.");
      return;
    }

    setIsSubmitting(true);
    try {
      await confirmForgotPassword(email, code, newPassword);
      navigate("/login", {
        replace: true,
        state: {
          email,
          notice: "Password updated! Sign in with your new password.",
        },
      });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to reset password."
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="space-y-1 text-center">
        <h1 className="text-2xl font-bold text-forest">Reset your password</h1>
        <p className="text-sm text-forest/75">
          {step === "request"
            ? "Enter your email to receive a password reset code."
            : "Enter the code sent to your email and choose a new password."}
        </p>
      </div>

      <AuthModeBanner />

      {notice && <AlertBanner variant="info" message={notice} />}
      {error && <AlertBanner variant="error" message={error} />}

      {step === "request" ? (
        <form onSubmit={handleRequestCode} className="space-y-4">
          <FormField
            id="forgot-email"
            label="Email address"
            type="email"
            required
            placeholder="you@example.com"
            icon={<Mail className="h-4 w-4" />}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />

          <button
            type="submit"
            disabled={isSubmitting}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-burgundy px-4 py-2.5 text-sm font-semibold text-cream shadow-sm transition-colors hover:bg-burgundy-700 disabled:opacity-60"
          >
            <span>{isSubmitting ? "Sending code..." : "Send Reset Code"}</span>
            <ArrowRight className="h-4 w-4 text-gold" />
          </button>
        </form>
      ) : (
        <form onSubmit={handleConfirmReset} className="space-y-4">
          <FormField
            id="reset-code"
            label="Reset code"
            type="text"
            required
            inputMode="numeric"
            placeholder="123456"
            icon={<KeyRound className="h-4 w-4" />}
            value={code}
            onChange={(e) => setCode(e.target.value)}
          />

          <FormField
            id="reset-password"
            label="New password"
            type="password"
            required
            placeholder="Minimum 8 characters"
            icon={<Lock className="h-4 w-4" />}
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
          />

          <button
            type="submit"
            disabled={isSubmitting}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-burgundy px-4 py-2.5 text-sm font-semibold text-cream shadow-sm transition-colors hover:bg-burgundy-700 disabled:opacity-60"
          >
            <span>{isSubmitting ? "Updating..." : "Update Password"}</span>
            <ArrowRight className="h-4 w-4 text-gold" />
          </button>
        </form>
      )}

      <div className="flex items-center justify-between text-xs">
        {step === "confirm" ? (
          <button
            type="button"
            onClick={() => setStep("request")}
            className="font-semibold text-forest hover:text-burgundy"
          >
            Use another email
          </button>
        ) : (
          <span />
        )}
        <Link to="/login" className="font-semibold text-burgundy hover:underline">
          Back to Sign In
        </Link>
      </div>
    </div>
  );
}
