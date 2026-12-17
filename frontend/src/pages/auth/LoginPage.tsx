import { useState, type FormEvent } from "react";
import { ArrowRight, Lock, Mail, Sparkles } from "lucide-react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { AlertBanner } from "../../components/ui/AlertBanner";
import { AuthModeBanner } from "../../components/ui/AuthModeBanner";
import { FormField } from "../../components/ui/FormField";
import { useAuth } from "../../context/AuthContext";
import {
  DEMO_DEFAULT_EMAIL,
  DEMO_DEFAULT_PASSWORD,
} from "../../services/authService";

interface LocationState {
  from?: { pathname?: string };
  notice?: string;
  email?: string;
}

/**
 * Sign-in page supporting AWS Cognito and clearly labelled local demo auth.
 */
export function LoginPage() {
  const { login, loginDemoQuick, authMode } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const state = (location.state as LocationState | null) ?? null;
  const redirectTarget = state?.from?.pathname || "/exchanges";

  const [email, setEmail] = useState(state?.email || "");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setIsSubmitting(true);

    try {
      const result = await login(email, password);
      if (result.requiresVerification) {
        navigate("/verify-email", {
          state: {
            email: result.email || email,
            notice: "Please verify your email before signing in.",
          },
        });
        return;
      }
      navigate(redirectTarget, { replace: true });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to sign in. Please try again."
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleDemoQuickSignIn() {
    setError("");
    setIsSubmitting(true);
    try {
      await loginDemoQuick();
      navigate(redirectTarget, { replace: true });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to sign in with demo account."
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="space-y-1 text-center">
        <h1 className="text-2xl font-bold text-forest">Welcome back</h1>
        <p className="text-sm text-forest/75">
          Sign in to manage your Secret Santa exchanges and wishlists.
        </p>
      </div>

      <AuthModeBanner />

      {state?.notice && <AlertBanner variant="success" message={state.notice} />}
      {error && <AlertBanner variant="error" message={error} />}

      <form onSubmit={handleSubmit} className="space-y-4">
        <FormField
          id="login-email"
          label="Email address"
          type="email"
          required
          autoComplete="email"
          placeholder="you@example.com"
          icon={<Mail className="h-4 w-4" />}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />

        <FormField
          id="login-password"
          label="Password"
          type="password"
          required
          autoComplete="current-password"
          placeholder="Enter your password"
          icon={<Lock className="h-4 w-4" />}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />

        <div className="flex justify-end">
          <Link
            to="/forgot-password"
            className="text-xs font-semibold text-burgundy hover:underline"
          >
            Forgot password?
          </Link>
        </div>

        <button
          type="submit"
          disabled={isSubmitting}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-burgundy px-4 py-2.5 text-sm font-semibold text-cream shadow-sm transition-colors hover:bg-burgundy-700 disabled:opacity-60"
        >
          <span>{isSubmitting ? "Signing in..." : "Sign In"}</span>
          <ArrowRight className="h-4 w-4 text-gold" />
        </button>
      </form>

      {authMode === "demo" && (
        <div className="space-y-2 border-t border-gold/30 pt-4">
          <button
            type="button"
            disabled={isSubmitting}
            onClick={handleDemoQuickSignIn}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-gold bg-forest px-4 py-2.5 text-sm font-semibold text-gold transition-colors hover:bg-forest-800 disabled:opacity-60"
          >
            <Sparkles className="h-4 w-4" />
            <span>Continue with Local Demo Account</span>
          </button>
          <p className="text-center text-xs text-forest/70">
            Demo credentials: <code>{DEMO_DEFAULT_EMAIL}</code> /{" "}
            <code>{DEMO_DEFAULT_PASSWORD}</code>
          </p>
        </div>
      )}

      <p className="text-center text-sm text-forest/80">
        New to SantaSync?{" "}
        <Link
          to="/signup"
          className="font-semibold text-burgundy hover:underline"
        >
          Create an account
        </Link>
      </p>
    </div>
  );
}
