import {
  confirmResetPassword,
  confirmSignUp,
  fetchAuthSession,
  fetchUserAttributes,
  getCurrentUser,
  resendSignUpCode,
  resetPassword,
  signIn,
  signOut,
  signUp,
} from "aws-amplify/auth";
import { configureAmplify, isCognitoConfigured } from "../config/amplify";
import type {
  AuthMode,
  AuthUser,
  ForgotPasswordResult,
  SignInResult,
  SignUpInput,
  SignUpResult,
} from "../types/auth";

interface DemoAccountRecord {
  id: string;
  name: string;
  email: string;
  password: string;
  verified: boolean;
  verificationCode: string;
  resetCode?: string;
}

const DEMO_USERS_KEY = "santasync_demo_users_v1";
const DEMO_SESSION_KEY = "santasync_demo_session_v1";
export const DEMO_DEFAULT_EMAIL = "demo@santasync.local";
export const DEMO_DEFAULT_PASSWORD = "SantaDemo123!";
const DEMO_STATIC_CODE = "123456";

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function getDefaultDemoAccounts(): DemoAccountRecord[] {
  return [
    {
      id: "demo-usr-001",
      name: "Avery Chen (Demo)",
      email: DEMO_DEFAULT_EMAIL,
      password: DEMO_DEFAULT_PASSWORD,
      verified: true,
      verificationCode: DEMO_STATIC_CODE,
    },
  ];
}

function loadDemoAccounts(): DemoAccountRecord[] {
  try {
    const raw = localStorage.getItem(DEMO_USERS_KEY);
    if (!raw) {
      const defaults = getDefaultDemoAccounts();
      localStorage.setItem(DEMO_USERS_KEY, JSON.stringify(defaults));
      return defaults;
    }
    const parsed = JSON.parse(raw) as DemoAccountRecord[];
    return Array.isArray(parsed) && parsed.length > 0
      ? parsed
      : getDefaultDemoAccounts();
  } catch {
    return getDefaultDemoAccounts();
  }
}

function saveDemoAccounts(accounts: DemoAccountRecord[]): void {
  localStorage.setItem(DEMO_USERS_KEY, JSON.stringify(accounts));
}

function toDemoAuthUser(record: DemoAccountRecord): AuthUser {
  return {
    id: record.id,
    email: record.email,
    name: record.name,
    emailVerified: record.verified,
    authMode: "demo",
  };
}

export function getActiveAuthMode(): AuthMode {
  return isCognitoConfigured() ? "cognito" : "demo";
}

export async function getCurrentSessionUser(): Promise<AuthUser | null> {
  if (!isCognitoConfigured()) {
    try {
      const raw = localStorage.getItem(DEMO_SESSION_KEY);
      if (!raw) {
        return null;
      }
      const parsed = JSON.parse(raw) as AuthUser;
      return parsed?.email ? parsed : null;
    } catch {
      return null;
    }
  }

  configureAmplify();
  try {
    const currentUser = await getCurrentUser();
    const session = await fetchAuthSession();
    if (!session.tokens) {
      return null;
    }
    const attributes = await fetchUserAttributes();
    return {
      id: currentUser.userId,
      email: attributes.email || currentUser.signInDetails?.loginId || "",
      name: attributes.name || attributes.email || "SantaSync Member",
      emailVerified: attributes.email_verified === "true",
      authMode: "cognito",
    };
  } catch {
    return null;
  }
}

export async function loginWithEmail(
  emailInput: string,
  password: string
): Promise<SignInResult> {
  const email = normalizeEmail(emailInput);

  if (!isCognitoConfigured()) {
    const accounts = loadDemoAccounts();
    const account = accounts.find((item) => item.email === email);
    if (!account || account.password !== password) {
      throw new Error("Invalid demo email or password.");
    }
    if (!account.verified) {
      return { requiresVerification: true, email: account.email };
    }
    const user = toDemoAuthUser(account);
    localStorage.setItem(DEMO_SESSION_KEY, JSON.stringify(user));
    return { user };
  }

  configureAmplify();
  const result = await signIn({ username: email, password });
  if (result.nextStep.signInStep === "CONFIRM_SIGN_UP") {
    return { requiresVerification: true, email };
  }
  if (!result.isSignedIn) {
    throw new Error(
      `Additional sign-in step required: ${result.nextStep.signInStep}`
    );
  }
  const user = await getCurrentSessionUser();
  if (!user) {
    throw new Error("Signed in, but could not load user session.");
  }
  return { user };
}

export async function registerUser(input: SignUpInput): Promise<SignUpResult> {
  const email = normalizeEmail(input.email);
  const name = input.name.trim();

  if (!isCognitoConfigured()) {
    const accounts = loadDemoAccounts();
    if (accounts.some((item) => item.email === email)) {
      throw new Error("A local demo account with this email already exists.");
    }
    const demoCode = DEMO_STATIC_CODE;
    const newAccount: DemoAccountRecord = {
      id: `demo-usr-${Date.now()}`,
      name,
      email,
      password: input.password,
      verified: false,
      verificationCode: demoCode,
    };
    saveDemoAccounts([...accounts, newAccount]);
    return { requiresVerification: true, email, demoCode };
  }

  configureAmplify();
  const result = await signUp({
    username: email,
    password: input.password,
    options: {
      userAttributes: {
        email,
        name,
      },
    },
  });

  return {
    requiresVerification: !result.isSignUpComplete,
    email,
  };
}

export async function verifyUserEmail(
  emailInput: string,
  code: string
): Promise<void> {
  const email = normalizeEmail(emailInput);

  if (!isCognitoConfigured()) {
    const accounts = loadDemoAccounts();
    const index = accounts.findIndex((item) => item.email === email);
    if (index === -1) {
      throw new Error("No local demo account found for that email.");
    }
    if (accounts[index].verificationCode !== code.trim()) {
      throw new Error("Invalid verification code. Use 123456 in local demo mode.");
    }
    accounts[index] = { ...accounts[index], verified: true };
    saveDemoAccounts(accounts);
    return;
  }

  configureAmplify();
  await confirmSignUp({
    username: email,
    confirmationCode: code.trim(),
  });
}

export async function resendVerificationEmail(
  emailInput: string
): Promise<{ demoCode?: string }> {
  const email = normalizeEmail(emailInput);

  if (!isCognitoConfigured()) {
    const accounts = loadDemoAccounts();
    const account = accounts.find((item) => item.email === email);
    if (!account) {
      throw new Error("No local demo account found for that email.");
    }
    return { demoCode: account.verificationCode };
  }

  configureAmplify();
  await resendSignUpCode({ username: email });
  return {};
}

export async function requestPasswordReset(
  emailInput: string
): Promise<ForgotPasswordResult> {
  const email = normalizeEmail(emailInput);

  if (!isCognitoConfigured()) {
    const accounts = loadDemoAccounts();
    const index = accounts.findIndex((item) => item.email === email);
    if (index === -1) {
      throw new Error("No local demo account found for that email.");
    }
    const demoCode = DEMO_STATIC_CODE;
    accounts[index] = { ...accounts[index], resetCode: demoCode };
    saveDemoAccounts(accounts);
    return { email, demoCode };
  }

  configureAmplify();
  await resetPassword({ username: email });
  return { email };
}

export async function completePasswordReset(
  emailInput: string,
  code: string,
  newPassword: string
): Promise<void> {
  const email = normalizeEmail(emailInput);

  if (!isCognitoConfigured()) {
    const accounts = loadDemoAccounts();
    const index = accounts.findIndex((item) => item.email === email);
    if (index === -1) {
      throw new Error("No local demo account found for that email.");
    }
    const expectedCode = accounts[index].resetCode || DEMO_STATIC_CODE;
    if (code.trim() !== expectedCode) {
      throw new Error("Invalid reset code. Use 123456 in local demo mode.");
    }
    accounts[index] = {
      ...accounts[index],
      password: newPassword,
      verified: true,
      resetCode: undefined,
    };
    saveDemoAccounts(accounts);
    return;
  }

  configureAmplify();
  await confirmResetPassword({
    username: email,
    confirmationCode: code.trim(),
    newPassword,
  });
}

export async function logoutSession(): Promise<void> {
  if (!isCognitoConfigured()) {
    localStorage.removeItem(DEMO_SESSION_KEY);
    return;
  }

  configureAmplify();
  await signOut();
}
