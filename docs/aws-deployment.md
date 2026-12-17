# SantaSync AWS Deployment & Cost Guide

> **Note:** Do not commit `.env`, `.env.local`, or AWS credentials to GitHub. All AWS configuration is injected via environment variables, SAM parameters, and IAM roles.

## 1. Local Development Mode (Zero AWS Cost)

SantaSync automatically runs in **Local Demo Mode** whenever `VITE_COGNITO_USER_POOL_ID` / `VITE_COGNITO_USER_POOL_CLIENT_ID` / `VITE_API_BASE_URL` are unset or contain `.env.example` placeholder values:
- Authentication simulates Cognito signup, verification (`123456`), password reset, and demo sign-in (`demo@santasync.local` / `SantaDemo123!`) in `localStorage`.
- Event, wishlist, restriction, matching, reveal, and dropout reassignment flows run against `frontend/src/services/localEventStore.ts`.

To run locally:
```bash
cd frontend
npm install
npm run dev
```

## 2. Backend Deployment (AWS SAM: Cognito + API Gateway + Lambda + DynamoDB + CloudWatch)

Prerequisites:
- AWS CLI configured with an IAM identity having CloudFormation/SAM deployment permissions (never store access keys in code)
- AWS SAM CLI (`sam --version`)
- Python 3.12+

### Step 1: Validate and Build the SAM Stack
```bash
sam validate --template-file aws/template.yaml
sam build --template-file aws/template.yaml
```

### Step 2: Deploy Backend Resources
Deploy `dev` (update `AllowedOrigin` after creating your Amplify URL, or pass comma-separated origins):
```bash
sam deploy \
  --template-file .aws-sam/build/template.yaml \
  --stack-name santasync-dev \
  --resolve-s3 \
  --capabilities CAPABILITY_IAM \
  --parameter-overrides \
    StageName=dev \
    AllowedOrigin="http://localhost:5173" \
    LogLevel=INFO
```

Record the CloudFormation stack outputs:
- `ApiEndpoint` -> `VITE_API_BASE_URL`
- `AwsRegion` -> `VITE_AWS_REGION`
- `CognitoUserPoolId` -> `VITE_COGNITO_USER_POOL_ID`
- `CognitoUserPoolClientId` -> `VITE_COGNITO_USER_POOL_CLIENT_ID`
- `DynamoDBTableName` -> `DYNAMODB_TABLE_NAME` (already wired into Lambda environment variables)

## 3. Frontend Hosting (AWS Amplify)

1. Push this repository to GitHub (excluding `.env*`, `node_modules/`, and `dist/`).
2. Open **AWS Amplify Console** -> **Create new app** -> **Host web app** -> Connect your GitHub repository and branch.
3. Amplify automatically detects `aws/amplify.yml` (or set build spec to `aws/amplify.yml` if connecting a monorepo root).
4. Configure **Environment variables** in Amplify Console (App settings -> Environment variables):
   - `VITE_APP_NAME=SantaSync`
   - `VITE_AWS_REGION=<stack output AwsRegion>`
   - `VITE_API_BASE_URL=<stack output ApiEndpoint>`
   - `VITE_COGNITO_USER_POOL_ID=<stack output CognitoUserPoolId>`
   - `VITE_COGNITO_USER_POOL_CLIENT_ID=<stack output CognitoUserPoolClientId>`
5. Configure **Rewrites and redirects** in Amplify Console for React Router SPA routes:
   - Source address: `</^[^.]+$|\.(?!(css|gif|ico|jpg|js|png|txt|svg|woff|woff2|ttf|map|json)$)([^.]+$)/>`
   - Target address: `/index.html`
   - Type: `200 (Rewrite)`
6. Copy your Amplify app URL (e.g., `https://main.xxxxxxxxxx.amplifyapp.com`) and re-run `sam deploy` with:
   ```bash
   AllowedOrigin="http://localhost:5173,https://main.xxxxxxxxxx.amplifyapp.com"
   ```

## 4. Least-Privilege Security & Monitoring Highlights

- **Cognito JWT Authorizer:** Every `/events*`, `/wishlists*`, `/restrictions*`, `/draw`, `/reassign`, and `/my-assignment` API Gateway route requires a valid Cognito JWT ID/Access token.
- **Scoped IAM Policies:** Each Lambda function has explicit per-function DynamoDB permissions scoped strictly to `!GetAtt SantaSyncTable.Arn`:
  - `HealthCheckFunction`: no DynamoDB permissions.
  - `WishlistsApiFunction`: `GetItem`, `PutItem`, `Query` only (no `DeleteItem` or `Scan`).
  - `RestrictionsApiFunction`: `GetItem`, `PutItem`, `DeleteItem`, `Query` only.
  - `EventsApiFunction` & `DrawApiFunction`: `GetItem`, `PutItem`, `UpdateItem`, `DeleteItem`, `Query`, `ConditionCheckItem` (supports `TransactWriteItems` conditional version checks; no `Scan` or wildcard `*` resources).
- **DynamoDB Encryption & Recovery:** Server-side encryption (`SSEEnabled: true`) and Point-in-Time Recovery (`PointInTimeRecoveryEnabled: true`) enabled on `SantaSyncTable`.
- **CloudWatch Structured Logging:** All Lambda functions emit single-line JSON logs with `requestId`, `method`, `path`, and `LOG_LEVEL` filtering; API Gateway writes structured access logs to `/aws/apigateway/SantaSyncApi-{StageName}` with 14-day retention.

## 5. Estimated AWS Monthly Costs (Hackathon / Production)

Assuming `us-east-1` pricing for a hackathon demo (~100 users, ~5,000 API requests/month, ~10 MB data):

| Service | Free Tier / Billing Model | Estimated Hackathon Cost | Estimated Small Team (1,000 users / 100k req/mo) |
| --- | --- | --- | --- |
| **Amazon Cognito** | 10,000 MAU free (Essentials/Lite) | **\$0.00** | **\$0.00** |
| **AWS Lambda** | 1M requests & 400k GB-sec/mo free | **\$0.00** | **\$0.00** |
| **API Gateway (HTTP API)** | 1M requests/mo free (first 12 mos), then \$1.00/M | **\$0.00** (or ~\$0.01 after free tier) | **\$0.00 – \$0.10** |
| **Amazon DynamoDB** | On-Demand (`PAY_PER_REQUEST`), 25 GB free + PITR | **\$0.00 – \$0.05** (PITR ~\$0.20/GB-mo) | **\$0.10 – \$0.50** |
| **AWS Amplify Hosting** | 1,000 build min/mo & 15 GB served free | **\$0.00** | **\$0.00 – \$0.50** |
| **CloudWatch Logs** | 5 GB ingestion & 5 GB archive free (14-day retention) | **\$0.00** | **\$0.00 – \$0.25** |
| **Total Estimated Monthly Cost** | | **~\$0.00 – \$0.05 / month** | **~\$0.10 – \$1.35 / month** |

> Tip: Set an AWS Budget alert (e.g., \$5/month) and run `sam delete --stack-name santasync-dev` when tearing down temporary hackathon environments.
