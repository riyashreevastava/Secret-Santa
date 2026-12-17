import { Amplify } from "aws-amplify";
import { env } from "./env";

let configured = false;

const PLACEHOLDER_PATTERNS = [/XXXX/i, /^x+$/i, /example/i];

function isRealValue(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) {
    return false;
  }
  return !PLACEHOLDER_PATTERNS.some((pattern) => pattern.test(trimmed));
}

/**
 * Returns true when non-placeholder Cognito User Pool settings are provided.
 */
export function isCognitoConfigured(): boolean {
  return (
    isRealValue(env.cognitoUserPoolId) &&
    isRealValue(env.cognitoUserPoolClientId)
  );
}

/**
 * Configure AWS Amplify Cognito settings when valid environment variables are provided.
 */
export function configureAmplify(): void {
  if (configured) {
    return;
  }

  if (isCognitoConfigured()) {
    Amplify.configure({
      Auth: {
        Cognito: {
          userPoolId: env.cognitoUserPoolId,
          userPoolClientId: env.cognitoUserPoolClientId,
          loginWith: {
            email: true,
          },
        },
      },
    });
  }

  configured = true;
}
