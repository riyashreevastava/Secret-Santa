/// <reference types="vite/client" />

const metaEnv = import.meta.env ?? {};

export const env = {
  appName: metaEnv.VITE_APP_NAME || "SantaSync",
  apiBaseUrl: metaEnv.VITE_API_BASE_URL || "",
  awsRegion: metaEnv.VITE_AWS_REGION || "us-east-1",
  cognitoUserPoolId: metaEnv.VITE_COGNITO_USER_POOL_ID || "",
  cognitoUserPoolClientId: metaEnv.VITE_COGNITO_USER_POOL_CLIENT_ID || "",
} as const;

export function isApiConfigured(): boolean {
  const url = env.apiBaseUrl.trim();
  return Boolean(url) && !/example\.com/i.test(url);
}
