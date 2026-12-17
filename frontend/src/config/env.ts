/// <reference types="vite/client" />

const metaEnv = import.meta.env ?? {};

export const env = {
  appName: metaEnv.VITE_APP_NAME || "SantaSync",
  apiBaseUrl: metaEnv.VITE_API_BASE_URL || "",
  awsRegion: metaEnv.VITE_AWS_REGION || "us-east-1",
  cognitoUserPoolId: metaEnv.VITE_COGNITO_USER_POOL_ID || "",
  cognitoUserPoolClientId: metaEnv.VITE_COGNITO_USER_POOL_CLIENT_ID || "",
} as const;

const PLACEHOLDER_PATTERNS = [/XXXX/i, /^x+$/i, /example/i];

export function isRealConfigValue(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) {
    return false;
  }
  return !PLACEHOLDER_PATTERNS.some((pattern) => pattern.test(trimmed));
}

export function hasValidApiUrl(apiBaseUrl: string): boolean {
  const url = apiBaseUrl.trim();
  return Boolean(url) && !/example\.com/i.test(url);
}

export function hasValidCognitoConfig(
  userPoolId: string,
  userPoolClientId: string
): boolean {
  return (
    isRealConfigValue(userPoolId) && isRealConfigValue(userPoolClientId)
  );
}

export function isApiConfigured(): boolean {
  return hasValidApiUrl(env.apiBaseUrl);
}
