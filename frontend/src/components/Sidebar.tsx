import { useEffect } from "react";
import {
  Gift,
  Home,
  ListChecks,
  LogIn,
  LogOut,
  PlusCircle,
  Sparkles,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { Link, NavLink, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

interface SidebarProps {
  mobileOpen: boolean;
  onClose: () => void;
  showDesktop?: boolean;
}

const SIDEBAR_LINKS = [
  { to: "/", label: "Overview", icon: Home, end: true },
  { to: "/exchanges", label: "Dashboard & Exchanges", icon: Users, end: true },
  { to: "/reveal", label: "Secret Santa Reveal", icon: Sparkles, end: true },
  { to: "/exchanges/create", label: "Create Exchange", icon: PlusCircle, end: true },
  { to: "/exchanges/join", label: "Join Exchange", icon: UserPlus, end: true },
  { to: "/wishlist", label: "Wishlist", icon: ListChecks, end: true },
] as const;

/**
 * Responsive navigation sidebar (pinned on desktop workspace views, drawer on mobile).
 */
export function Sidebar({
  mobileOpen,
  onClose,
  showDesktop = false,
}: SidebarProps) {
  const { user, isAuthenticated, authMode, logout } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (!mobileOpen) {
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobileOpen, onClose]);

  async function handleLogout() {
    await logout();
    onClose();
    navigate("/");
  }

  const navItemClass = ({ isActive }: { isActive: boolean }) =>
    [
      "flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors",
      isActive
        ? "bg-forest text-gold shadow-sm ring-1 ring-gold/40"
        : "text-forest/80 hover:bg-cream-200/80 hover:text-forest",
    ].join(" ");

  const content = (
    <div className="flex h-full flex-col justify-between bg-cream-100 p-4 text-forest">
      <div className="space-y-6">
        <div className="flex items-center justify-between border-b border-gold/30 pb-3 lg:hidden">
          <Link
            to="/"
            onClick={onClose}
            className="flex items-center gap-2 font-bold text-forest"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-burgundy text-gold">
              <Gift className="h-4 w-4" />
            </span>
            <span>
              Santa<span className="text-burgundy">Sync</span>
            </span>
          </Link>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close navigation sidebar"
            className="rounded-lg p-1.5 text-forest/70 hover:bg-cream-200"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="space-y-1.5" aria-label="Sidebar navigation">
          <p className="px-3 pb-1 text-xs font-semibold uppercase tracking-wider text-forest/55">
            Workspace
          </p>
          {SIDEBAR_LINKS.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                onClick={onClose}
                className={navItemClass}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>
      </div>

      <div className="space-y-3 border-t border-gold/30 pt-4">
        <div className="rounded-xl border border-gold/30 bg-cream px-3 py-2.5 text-xs">
          <div className="flex items-center gap-1.5 font-semibold text-forest">
            <Sparkles className="h-3.5 w-3.5 text-gold-600" />
            <span>
              {authMode === "cognito" ? "AWS Cognito" : "Local Demo Auth"}
            </span>
          </div>
          {isAuthenticated && user ? (
            <p className="mt-1 truncate text-forest/75" title={user.email}>
              Signed in as <span className="font-medium">{user.name}</span>
            </p>
          ) : (
            <p className="mt-1 text-forest/70">Not signed in</p>
          )}
        </div>

        {isAuthenticated ? (
          <button
            type="button"
            onClick={handleLogout}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-burgundy/30 bg-burgundy/10 px-3.5 py-2 text-sm font-semibold text-burgundy transition-colors hover:bg-burgundy hover:text-cream"
          >
            <LogOut className="h-4 w-4" />
            <span>Sign Out</span>
          </button>
        ) : (
          <Link
            to="/login"
            onClick={onClose}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-burgundy px-3.5 py-2 text-sm font-semibold text-cream transition-colors hover:bg-burgundy-700"
          >
            <LogIn className="h-4 w-4 text-gold" />
            <span>Sign In</span>
          </Link>
        )}
      </div>
    </div>
  );

  return (
    <>
      {showDesktop && (
        <aside className="hidden w-64 shrink-0 border-r border-gold/30 lg:block">
          <div className="sticky top-16 h-[calc(100vh-4rem)] overflow-y-auto">
            {content}
          </div>
        </aside>
      )}

      {mobileOpen && (
        <div
          className="fixed inset-0 z-50 flex lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Mobile navigation drawer"
        >
          <div
            className="fixed inset-0 bg-forest-950/60 backdrop-blur-sm"
            onClick={onClose}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-72 max-w-[85vw] border-r border-gold/40 bg-cream-100 shadow-2xl">
            {content}
          </aside>
        </div>
      )}
    </>
  );
}
