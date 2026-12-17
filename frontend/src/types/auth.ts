export type AuthMode = "cognito" | "demo";

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  emailVerified: boolean;
  authMode: AuthMode;
}

export interface SignUpInput {
  name: string;
  email: string;
  password: string;
}

export interface SignUpResult {
  requiresVerification: boolean;
  email: string;
  demoCode?: string;
}

export interface SignInResult {
  user?: AuthUser;
  requiresVerification?: boolean;
  email?: string;
}

export interface ForgotPasswordResult {
  email: string;
  demoCode?: string;
}
