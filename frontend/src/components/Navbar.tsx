import {
  Gift,
  LogIn,
  LogOut,
  Menu,
  PlusCircle,
  UserPlus,
} from "lucide-react";
import { Link, NavLink, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

interface NavbarProps {
  onOpenSidebar: () => void;
}

const NAV_ITEMS = [
  { to: "/", label: "Overview", end: true },
  { to: "/exchanges", label: "Dashboard", end: false },
  { to: "/reveal", label: "Reveal", end: false },
  { to: "/wishlist", label: "Wishlist", end: false },
] as const;

/**
 * Responsive top navigation bar with exchange actions, session controls, and sidebar trigger.
 */
export function Navbar({ onOpenSidebar }: NavbarProps) {
  const { user, isAuthenticated, authMode, logout } = useAuth();
  const navigate = useNavigate();

  const linkClassName = ({ isActive }: { isActive: boolean }) =>
    [
      "rounded-lg px-3 py-2 text-sm font-medium transition-colors",
      isActive
        ? "border border-gold/40 bg-forest-800 text-gold"
        : "text-cream/90 hover:bg-forest-800 hover:text-cream",
    ].join(" ");

  async function handleLogout() {
    await logout();
    navigate("/");
  }

  return (
    <header className="sticky top-0 z-40 border-b border-gold/30 bg-forest text-cream shadow-sm">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
        <div className="flex items-center gap-3">
          <button
            type="button"
            className="inline-flex items-center justify-center rounded-lg p-2 text-cream hover:bg-forest-800 lg:hidden"
            onClick={onOpenSidebar}
            aria-label="Open navigation menu"
          >
            <Menu className="h-6 w-6" />
          </button>

          <Link
            to="/"
            className="flex items-center gap-2.5 text-lg font-bold tracking-tight text-cream"
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-burgundy text-gold ring-1 ring-gold/50">
              <Gift className="h-5 w-5" />
            </span>
            <span>
              Santa<span className="text-gold">Sync</span>
            </span>
          </Link>
        </div>

        <nav className="hidden items-center gap-1.5 md:flex" aria-label="Primary">
          {NAV_ITEMS.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={linkClassName}
            >
              {item.label}
            </NavLink>
          ))}
        </nav>

        <div className="flex items-center gap-2.5">
          <Link
            to="/exchanges/join"
            className="hidden items-center gap-1.5 rounded-lg border border-gold/40 bg-forest-800 px-3 py-1.5 text-xs font-semibold text-cream transition-colors hover:border-gold hover:text-gold sm:inline-flex"
          >
            <UserPlus className="h-3.5 w-3.5 text-gold" />
            <span>Join Exchange</span>
          </Link>

          <Link
            to="/exchanges/create"
            className="hidden items-center gap-1.5 rounded-lg bg-gold px-3 py-1.5 text-xs font-semibold text-forest transition-colors hover:bg-gold-200 sm:inline-flex"
          >
            <PlusCircle className="h-3.5 w-3.5" />
            <span>Create Exchange</span>
          </Link>

          {isAuthenticated && user ? (
            <div className="flex items-center gap-2">
              <span
                className="hidden items-center gap-1.5 rounded-full border border-gold/30 bg-forest-950/70 px-3 py-1 text-xs font-medium text-cream/90 xl:inline-flex"
                title={user.email}
              >
                <span className="h-2 w-2 rounded-full bg-gold" />
                {user.name}
                {authMode === "demo" && (
                  <span className="text-[10px] text-gold">(Demo)</span>
                )}
              </span>
              <button
                type="button"
                onClick={handleLogout}
                className="inline-flex items-center gap-1.5 rounded-lg bg-burgundy px-3 py-2 text-xs font-semibold text-cream ring-1 ring-gold/40 transition-colors hover:bg-burgundy-700 sm:text-sm"
              >
                <LogOut className="h-4 w-4 text-gold" />
                <span className="hidden sm:inline">Logout</span>
              </button>
            </div>
          ) : (
            <Link
              to="/login"
              className="inline-flex items-center gap-2 rounded-lg bg-burgundy px-3.5 py-2 text-xs font-semibold text-cream ring-1 ring-gold/40 transition-colors hover:bg-burgundy-700 sm:text-sm"
            >
              <LogIn className="h-4 w-4 text-gold" />
              <span>Sign In</span>
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
