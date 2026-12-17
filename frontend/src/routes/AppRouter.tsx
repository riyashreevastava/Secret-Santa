import { BrowserRouter, Route, Routes } from "react-router-dom";
import { ProtectedRoute } from "../components/ProtectedRoute";
import { AuthLayout } from "../layouts/AuthLayout";
import { MainLayout } from "../layouts/MainLayout";
import { ForgotPasswordPage } from "../pages/auth/ForgotPasswordPage";
import { LoginPage } from "../pages/auth/LoginPage";
import { SignupPage } from "../pages/auth/SignupPage";
import { VerifyEmailPage } from "../pages/auth/VerifyEmailPage";
import { CreateExchangePage } from "../pages/CreateExchangePage";
import { DashboardPage } from "../pages/DashboardPage";
import { ExchangeDetailPage } from "../pages/ExchangeDetailPage";
import { HomePage } from "../pages/HomePage";
import { JoinExchangePage } from "../pages/JoinExchangePage";
import { NotFoundPage } from "../pages/NotFoundPage";
import { RevealPage } from "../pages/RevealPage";
import { WishlistPage } from "../pages/WishlistPage";

/**
 * Application route definitions with public auth routes and protected workspace routes.
 */
export function AppRouter() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<MainLayout />}>
          <Route index element={<HomePage />} />

          <Route element={<ProtectedRoute />}>
            <Route path="/dashboard" element={<DashboardPage />} />
            <Route path="/exchanges" element={<DashboardPage />} />
            <Route path="/exchanges/create" element={<CreateExchangePage />} />
            <Route path="/exchanges/join" element={<JoinExchangePage />} />
            <Route
              path="/exchanges/:eventId"
              element={<ExchangeDetailPage />}
            />
            <Route
              path="/exchanges/:eventId/reveal"
              element={<RevealPage />}
            />
            <Route path="/reveal" element={<RevealPage />} />
            <Route path="/wishlist" element={<WishlistPage />} />
          </Route>

          <Route path="*" element={<NotFoundPage />} />
        </Route>

        <Route element={<AuthLayout />}>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/signup" element={<SignupPage />} />
          <Route path="/verify-email" element={<VerifyEmailPage />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
