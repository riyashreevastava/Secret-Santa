import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "../..");

describe("SantaSync AWS SAM, Amplify, and Environment Configuration", () => {
  it("defines least-privilege IAM, Cognito authorizer, DynamoDB encryption, and CloudWatch logging in aws/template.yaml", () => {
    const templatePath = path.join(repoRoot, "aws", "template.yaml");
    const template = fs.readFileSync(templatePath, "utf8");

    // Cognito + API Gateway JWT authorizer + DynamoDB
    assert.match(template, /Type:\s*AWS::Serverless::HttpApi/);
    assert.match(template, /CognitoJwtAuthorizer:/);
    assert.match(template, /Type:\s*AWS::DynamoDB::Table/);
    assert.match(template, /SSEEnabled:\s*true/);
    assert.match(template, /PointInTimeRecoveryEnabled:\s*true/);
    assert.match(template, /Type:\s*AWS::Cognito::UserPool/);
    assert.match(template, /Type:\s*AWS::Cognito::UserPoolClient/);

    // Least-privilege IAM: no wildcard DynamoDBCrudPolicy or Resource: "*"
    assert.equal(/DynamoDBCrudPolicy/.test(template), false);
    assert.equal(/Resource:\s*"\*"/.test(template), false);
    assert.match(template, /Resource:\s*!GetAtt SantaSyncTable\.Arn/);

    // CloudWatch structured logging & access logs
    assert.match(template, /LogFormat:\s*JSON/);
    assert.match(template, /Type:\s*AWS::Logs::LogGroup/);
    assert.match(template, /AccessLogSettings:/);

    // Every backend endpoint wired
    assert.match(template, /Path:\s*\/health/);
    assert.match(template, /Path:\s*\/events/);
    assert.match(template, /Path:\s*\/events\/\{eventId\}\/my-assignment/);
    assert.match(template, /Path:\s*\/events\/\{eventId\}\/restrictions/);
    assert.match(template, /Path:\s*\/events\/\{eventId\}\/draw/);
    assert.match(template, /Path:\s*\/events\/\{eventId\}\/reassign/);
  });

  it("configures AWS Amplify build spec and excludes hardcoded secrets", () => {
    const amplifyPath = path.join(repoRoot, "aws", "amplify.yml");
    const amplify = fs.readFileSync(amplifyPath, "utf8");
    assert.match(amplify, /appRoot:\s*frontend/);
    assert.match(amplify, /baseDirectory:\s*dist/);
    assert.match(amplify, /npm run build/);

    const envExamplePath = path.join(repoRoot, ".env.example");
    const envExample = fs.readFileSync(envExamplePath, "utf8");
    assert.match(envExample, /VITE_API_BASE_URL=https:\/\/api\.example\.com\/dev/);
    assert.match(envExample, /VITE_COGNITO_USER_POOL_ID=us-east-1_XXXXXXXXX/);
    assert.match(envExample, /LOG_LEVEL=INFO/);
    assert.equal(/AKIA[0-9A-Z]{16}/.test(envExample), false);
  });

  it("preserves local development mode when placeholder env values are present", async () => {
    const {
      hasValidApiUrl,
      hasValidCognitoConfig,
      isApiConfigured,
    } = await import("../../frontend/src/config/env.ts");

    // With no .env loaded in Node test runner, defaults to local mode
    assert.equal(isApiConfigured(), false);

    // Placeholder .env.example values stay in local mode
    assert.equal(hasValidApiUrl("https://api.example.com/dev"), false);
    assert.equal(
      hasValidCognitoConfig("us-east-1_XXXXXXXXX", "xxxxxxxxxxxxxxxxxxxxxxxxxx"),
      false
    );

    // Real AWS outputs switch to Cognito + API Gateway mode
    assert.equal(
      hasValidApiUrl("https://abc123.execute-api.us-east-1.amazonaws.com/dev"),
      true
    );
    assert.equal(
      hasValidCognitoConfig("us-east-1_RealPool9", "1a2b3c4d5e6f7g8h9i0j"),
      true
    );
  });
});
