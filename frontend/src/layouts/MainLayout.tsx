import { useState } from "react";
import { Outlet, useLocation } from "react-router-dom";
import { Footer } from "../components/Footer";
import { Navbar } from "../components/Navbar";
import { Sidebar } from "../components/Sidebar";
import { useAuth } from "../context/AuthContext";

/**
 * Primary application shell with responsive navbar, sidebar, content area, and footer.
 */
export function MainLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const { isAuthenticated } = useAuth();
  const location = useLocation();
  const isWorkspaceRoute = location.pathname !== "/";
  const showDesktopSidebar = isAuthenticated || isWorkspaceRoute;

  return (
    <div className="flex min-h-screen flex-col bg-cream text-forest">
      <Navbar onOpenSidebar={() => setSidebarOpen(true)} />
      <div className="flex flex-1">
        <Sidebar
          mobileOpen={sidebarOpen}
          onClose={() => setSidebarOpen(false)}
          showDesktop={showDesktopSidebar}
        />
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6 lg:px-8">
          <Outlet />
        </main>
      </div>
      <Footer />
    </div>
  );
}
