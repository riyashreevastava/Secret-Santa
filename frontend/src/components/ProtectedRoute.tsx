import { Gift } from "lucide-react";
import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

/**
 * Guards routes that require an authenticated Cognito or local demo session.
 */
export function ProtectedRoute() {
  const { isAuthenticated, isLoading } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return (
      <div className="flex min-h-[50vh] flex-col items-center justify-center gap-3 text-forest">
        <span className="flex h-12 w-12 animate-pulse items-center justify-center rounded-2xl bg-forest text-gold ring-2 ring-gold/50">
          <Gift className="h-6 w-6" />
        </span>
        <p className="text-sm font-medium text-forest/80">
          Checking your SantaSync session...
        </p>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  return <Outlet />;
}
