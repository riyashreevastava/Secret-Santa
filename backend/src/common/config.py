"""Configuration loader for SantaSync Lambda functions."""

from dataclasses import dataclass
import os


@dataclass(frozen=True)
class Settings:
    """Environment-backed runtime settings for Lambda handlers."""

    aws_region: str
    stage: str
    dynamodb_table_name: str
    cognito_user_pool_id: str
    cognito_client_id: str
    allowed_origin: str
    log_level: str


def get_settings() -> Settings:
    """Load runtime configuration from environment variables (never hardcoded secrets)."""
    return Settings(
        aws_region=os.environ.get("AWS_REGION", "us-east-1"),
        stage=os.environ.get("STAGE", "dev"),
        dynamodb_table_name=os.environ.get("DYNAMODB_TABLE_NAME", "SantaSyncTable-dev"),
        cognito_user_pool_id=os.environ.get("COGNITO_USER_POOL_ID", ""),
        cognito_client_id=os.environ.get("COGNITO_CLIENT_ID", ""),
        allowed_origin=os.environ.get("ALLOWED_ORIGIN", "*"),
        log_level=os.environ.get("LOG_LEVEL", "INFO").upper(),
    )
