"""Muhit sozlamalari (.env yoki environment orqali)."""

from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=(".env", "../.env"), extra="ignore")

    env: str = "dev"
    database_url: str = "postgresql+asyncpg://tezdukon:tezdukon@localhost:5433/tezdukon"

    secret_key: str = "change-me"
    access_token_minutes: int = 60 * 12
    refresh_token_days: int = 30

    # Mini App va webhook uchun tashqi manzil (masalan https://tezdukon.uz)
    public_url: str = "http://localhost:5173"
    cors_origins: list[str] = ["http://localhost:5173"]

    # Yuklangan fayllar (mahsulot rasmlari); production'da Docker volume
    media_root: str = "media"

    # Telegram initData necha soniyagacha amal qiladi
    tg_init_data_ttl: int = 60 * 60 * 24

    # Tezdukon'ning o'z boti (@tezdukon_bot) va platforma administratorlari (Telegram ID)
    platform_bot_token: str | None = None
    platform_admin_ids: list[int] = []

    # AI yordamchi (OpenAI bilan mos API). Kalit bo'sh bo'lsa funksiya o'chiq.
    ai_base_url: str | None = None
    ai_api_key: str | None = None
    ai_model: str = "auto"
    # AI sotuvchi: kuniga javob beriladigan xabarlar chegarasi (do'kon vaqt zonasida)
    ai_daily_limit_per_tenant: int = 200
    ai_daily_limit_per_user: int = 30

    # Tezdukon obunasi (inPAY API v2). Kalit bo'sh bo'lsa onlayn to'lov o'chiq.
    inpay_base_url: str = "https://inpay.uz/api/v2"
    inpay_api_key: str | None = None
    inpay_webhook_secret: str | None = None
    # «Biznes» tarifi — saytdagi narx bilan bir xil (frontend/tools/landing.mjs)
    #: Tezdukon kassasi orqali qabul qilingan do'kon to'lovidan ushlanadigan foiz (inPAY komissiyasi)
    platform_fee_percent: float = 6.0
    #: Tezdukon kassasidan birinchi to'lovdan keyin necha kun foydalanish mumkin
    platform_grace_days: int = 10
    subscription_price: int = 199_000
    subscription_trial_days: int = 30
    # Loyihani qo'llab-quvvatlash havolasi (bo'sh bo'lsa tugma ko'rinmaydi)
    donate_url: str | None = None


@lru_cache
def get_settings() -> Settings:
    return Settings()
