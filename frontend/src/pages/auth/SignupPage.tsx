import { useState, type FormEvent } from "react";
import { ArrowRight, Lock, Mail, User } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { AlertBanner } from "../../components/ui/AlertBanner";
import { AuthModeBanner } from "../../components/ui/AuthModeBanner";
import { FormField } from "../../components/ui/FormField";
import { useAuth } from "../../context/AuthContext";

/**
 * Account registration page routing to email verification on completion.
 */
export function SignupPage() {
  const { signup } = useAuth();
  const navigate = useNavigate();

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");

    if (password.length < 8) {
      setError("Password must be at least 8 characters long.");
      return;
    }
    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await signup({ name, email, password });
      if (result.requiresVerification) {
        navigate("/verify-email", {
          state: {
            email: result.email,
            demoCode: result.demoCode,
            notice: result.demoCode
              ? `Local demo account created. Enter verification code ${result.demoCode} below.`
              : "Account created! Check your inbox for your verification code.",
          },
        });
        return;
      }
      navigate("/login", {
        state: {
          email: result.email,
          notice: "Account created! You can now sign in.",
        },
      });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to create account."
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="space-y-1 text-center">
        <h1 className="text-2xl font-bold text-forest">Create your account</h1>
        <p className="text-sm text-forest/75">
          Host or join Secret Santa exchanges with your team or friends.
        </p>
      </div>

      <AuthModeBanner />

      {error && <AlertBanner variant="error" message={error} />}

      <form onSubmit={handleSubmit} className="space-y-4">
        <FormField
          id="signup-name"
          label="Full name"
          type="text"
          required
          autoComplete="name"
          placeholder="Avery Chen"
          icon={<User className="h-4 w-4" />}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />

        <FormField
          id="signup-email"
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
          id="signup-password"
          label="Password"
          type="password"
          required
          autoComplete="new-password"
          placeholder="Minimum 8 characters"
          hint="Use at least 8 characters with uppercase, lowercase, and a number."
          icon={<Lock className="h-4 w-4" />}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />

        <FormField
          id="signup-confirm"
          label="Confirm password"
          type="password"
          required
          autoComplete="new-password"
          placeholder="Re-enter your password"
          icon={<Lock className="h-4 w-4" />}
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
        />

        <button
          type="submit"
          disabled={isSubmitting}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-burgundy px-4 py-2.5 text-sm font-semibold text-cream shadow-sm transition-colors hover:bg-burgundy-700 disabled:opacity-60"
        >
          <span>{isSubmitting ? "Creating account..." : "Create Account"}</span>
          <ArrowRight className="h-4 w-4 text-gold" />
        </button>
      </form>

      <p className="text-center text-sm text-forest/80">
        Already have an account?{" "}
        <Link
          to="/login"
          className="font-semibold text-burgundy hover:underline"
        >
          Sign in
        </Link>
      </p>
    </div>
  );
}
