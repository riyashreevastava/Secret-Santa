import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  DEMO_DEFAULT_EMAIL,
  DEMO_DEFAULT_PASSWORD,
  completePasswordReset,
  getActiveAuthMode,
  getCurrentSessionUser,
  loginWithEmail,
  logoutSession,
  registerUser,
  requestPasswordReset,
  resendVerificationEmail,
  verifyUserEmail,
} from "../services/authService";
import type {
  AuthMode,
  AuthUser,
  ForgotPasswordResult,
  SignInResult,
  SignUpInput,
  SignUpResult,
} from "../types/auth";

interface AuthContextValue {
  user: AuthUser | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  authMode: AuthMode;
  login: (email: string, password: string) => Promise<SignInResult>;
  loginDemoQuick: () => Promise<SignInResult>;
  signup: (input: SignUpInput) => Promise<SignUpResult>;
  verifyEmail: (email: string, code: string) => Promise<void>;
  resendCode: (email: string) => Promise<{ demoCode?: string }>;
  forgotPassword: (email: string) => Promise<ForgotPasswordResult>;
  confirmForgotPassword: (
    email: string,
    code: string,
    newPassword: string
  ) => Promise<void>;
  logout: () => Promise<void>;
  refreshSession: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

/**
 * Provides authentication state, session persistence, and Cognito/demo auth actions.
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const authMode = getActiveAuthMode();

  const refreshSession = useCallback(async () => {
    setIsLoading(true);
    try {
      const sessionUser = await getCurrentSessionUser();
      setUser(sessionUser);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshSession();
  }, [refreshSession]);

  const login = useCallback(
    async (email: string, password: string): Promise<SignInResult> => {
      const result = await loginWithEmail(email, password);
      if (result.user) {
        setUser(result.user);
      }
      return result;
    },
    []
  );

  const loginDemoQuick = useCallback(async (): Promise<SignInResult> => {
    return login(DEMO_DEFAULT_EMAIL, DEMO_DEFAULT_PASSWORD);
  }, [login]);

  const signup = useCallback(async (input: SignUpInput): Promise<SignUpResult> => {
    return registerUser(input);
  }, []);

  const verifyEmail = useCallback(
    async (email: string, code: string): Promise<void> => {
      await verifyUserEmail(email, code);
    },
    []
  );

  const resendCode = useCallback(
    async (email: string): Promise<{ demoCode?: string }> => {
      return resendVerificationEmail(email);
    },
    []
  );

  const forgotPassword = useCallback(
    async (email: string): Promise<ForgotPasswordResult> => {
      return requestPasswordReset(email);
    },
    []
  );

  const confirmForgotPassword = useCallback(
    async (email: string, code: string, newPassword: string): Promise<void> => {
      await completePasswordReset(email, code, newPassword);
    },
    []
  );

  const logout = useCallback(async (): Promise<void> => {
    await logoutSession();
    setUser(null);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      isAuthenticated: Boolean(user),
      isLoading,
      authMode,
      login,
      loginDemoQuick,
      signup,
      verifyEmail,
      resendCode,
      forgotPassword,
      confirmForgotPassword,
      logout,
      refreshSession,
    }),
    [
      user,
      isLoading,
      authMode,
      login,
      loginDemoQuick,
      signup,
      verifyEmail,
      resendCode,
      forgotPassword,
      confirmForgotPassword,
      logout,
      refreshSession,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

/**
 * Access the SantaSync authentication context.
 */
export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside an AuthProvider.");
  }
  return ctx;
}
