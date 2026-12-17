import { Amplify } from "aws-amplify";
import { env, hasValidCognitoConfig } from "./env";

let configured = false;

/**
 * Returns true when non-placeholder Cognito User Pool settings are provided.
 */
export function isCognitoConfigured(): boolean {
  return hasValidCognitoConfig(
    env.cognitoUserPoolId,
    env.cognitoUserPoolClientId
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
