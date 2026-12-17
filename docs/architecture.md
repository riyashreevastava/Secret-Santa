# SantaSync Architecture Overview

## Stack Summary

- **Frontend Hosting:** AWS Amplify hosting a React + Vite SPA (`frontend/`, build spec in `aws/amplify.yml`).
- **Authentication:** Amazon Cognito User Pool (`SantaSyncUserPool` + `SantaSyncUserPoolClient`) integrated via AWS Amplify (`aws-amplify/auth`).
- **API Layer:** Amazon API Gateway HTTP API (`SantaSyncApi`) with `CognitoJwtAuthorizer` forwarding requests to five Python 3.12 AWS Lambda functions:
  - `HealthCheckFunction` (`GET /health`)
  - `EventsApiFunction` (`/events*`)
  - `WishlistsApiFunction` (`/events/{eventId}/wishlists*`, `/my-assignment`, `/assignment`, `403` on `/assignments`)
  - `RestrictionsApiFunction` (`/events/{eventId}/restrictions*`)
  - `DrawApiFunction` (`/events/{eventId}/draw`, `/events/{eventId}/reassign`)
- **Persistence:** Amazon DynamoDB single-table design (`SantaSyncTable`, `PAY_PER_REQUEST`, SSE + PITR enabled) with conditional writes (`TransactWriteItems` + `assignmentVersion`) for atomic draw locking and dropout reassignment.
- **Observability:** Structured JSON CloudWatch Logs on all Lambda functions and HTTP API access logs (`14`-day retention).

## Local Development vs. AWS Mode

- When `VITE_API_BASE_URL` or `VITE_COGNITO_USER_POOL_ID` / `VITE_COGNITO_USER_POOL_CLIENT_ID` use placeholder or empty values, the frontend runs in **Local Demo Mode** (`authService.ts` + `localEventStore.ts`).
- When real AWS Cognito and API Gateway outputs are provided in `.env.local` or Amplify environment variables, requests route directly through Cognito JWT authentication and API Gateway.

See [aws-deployment.md](aws-deployment.md) for deployment commands and cost estimates.
