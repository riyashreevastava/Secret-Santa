import { Gift, Sparkles } from "lucide-react";
import { Link } from "react-router-dom";

/**
 * Shared application footer with navigation links and stack summary.
 */
export function Footer() {
  return (
    <footer className="border-t border-gold/30 bg-forest text-cream/85">
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
        <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-3 sm:col-span-2">
            <Link
              to="/"
              className="inline-flex items-center gap-2 text-lg font-bold text-cream"
            >
              <Gift className="h-5 w-5 text-gold" />
              <span>
                Santa<span className="text-gold">Sync</span>
              </span>
            </Link>
            <p className="max-w-md text-sm text-cream/75">
              Intelligent Secret Santa exchange coordination with private wishlists,
              smart exclusions, and AWS serverless security.
            </p>
          </div>

          <div className="space-y-2 text-sm">
            <p className="font-semibold text-gold">Platform</p>
            <ul className="space-y-1.5 text-cream/80">
              <li>
                <Link to="/exchanges/create" className="hover:text-gold">
                  Create Exchange
                </Link>
              </li>
              <li>
                <Link to="/exchanges/join" className="hover:text-gold">
                  Join Exchange
                </Link>
              </li>
              <li>
                <Link to="/wishlist" className="hover:text-gold">
                  Wishlist
                </Link>
              </li>
            </ul>
          </div>

          <div className="space-y-2 text-sm">
            <p className="font-semibold text-gold">Account</p>
            <ul className="space-y-1.5 text-cream/80">
              <li>
                <Link to="/login" className="hover:text-gold">
                  Sign In
                </Link>
              </li>
              <li>
                <Link to="/signup" className="hover:text-gold">
                  Create Account
                </Link>
              </li>
              <li>
                <Link to="/forgot-password" className="hover:text-gold">
                  Reset Password
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-8 flex flex-col items-center justify-between gap-2 border-t border-gold/20 pt-6 text-xs text-cream/70 sm:flex-row">
          <span className="inline-flex items-center gap-1.5">
            <Sparkles className="h-3.5 w-3.5 text-gold" />
            Built for AWS Winter Hackathon
          </span>
          <span>
            React • Tailwind CSS • Python • AWS Lambda • Cognito • DynamoDB • Amplify
          </span>
        </div>
      </div>
    </footer>
  );
}
