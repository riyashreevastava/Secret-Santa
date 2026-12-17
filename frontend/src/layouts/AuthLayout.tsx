import { ArrowLeft, Gift } from "lucide-react";
import { Link, Outlet } from "react-router-dom";

/**
 * Centered layout shell for authentication pages (Cognito sign-in / sign-up).
 */
export function AuthLayout() {
  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden bg-forest px-4 py-12 text-cream sm:px-6">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 left-1/2 h-72 w-72 -translate-x-1/2 rounded-full bg-gold/10 blur-3xl"
      />
      <div className="relative w-full max-w-md space-y-6">
        <div className="flex flex-col items-center text-center">
          <Link to="/" className="flex items-center gap-2.5 text-2xl font-bold">
            <span className="flex h-11 w-11 animate-float-gentle items-center justify-center rounded-xl bg-burgundy text-gold ring-1 ring-gold/60">
              <Gift className="h-6 w-6" />
            </span>
            <span>
              Santa<span className="text-gold">Sync</span>
            </span>
          </Link>
          <p className="mt-2 text-sm text-cream/80">
            Intelligent Secret Santa Gift Exchange Platform
          </p>
        </div>

        <div className="rounded-2xl border border-gold/40 bg-cream p-6 text-forest shadow-xl sm:p-8">
          <Outlet />
        </div>

        <div className="text-center">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-cream/80 transition-colors hover:text-gold"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to SantaSync Home
          </Link>
        </div>
      </div>
    </div>
  );
}
