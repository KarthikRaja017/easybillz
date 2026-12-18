from functools import lru_cache
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")
    database_url: str = "sqlite:///./easybillz.db"
    jwt_secret: str = "dev-only-change-me-please-use-long-secret"
    jwt_algorithm: str = "HS256"
    access_token_expire_minutes: int = 1440
    seed_password: str = "EasyBillz@123"
    cors_origins: str = "http://localhost:3000"
    rate_limit_per_minute: int = 600
    public_rate_limit_per_minute: int = 120
    razorpay_key_id: str = ""
    razorpay_key_secret: str = ""
    allow_demo_subscription_change: bool = False
    llm_api_key: str = ""
    llm_model: str = ""
    expose_reset_token: bool = False
    environment: str = "development"

    @property
    def cors_list(self):
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()
