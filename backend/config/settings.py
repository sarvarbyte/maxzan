"""Maxzan backend sozlamalari.

Barcha maxfiy va muhitga bog'liq qiymatlar environment o'zgaruvchilaridan olinadi
(.env.example ga qarang).
"""

import os
from datetime import timedelta
from pathlib import Path

import dj_database_url
from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BASE_DIR / ".env")


def env_bool(name: str, default: bool = False) -> bool:
    return os.environ.get(name, str(default)).lower() in {"1", "true", "yes", "on"}


def env_list(name: str, default: str = "") -> list[str]:
    return [item.strip() for item in os.environ.get(name, default).split(",") if item.strip()]


SECRET_KEY = os.environ.get("DJANGO_SECRET_KEY", "dev-only-insecure-key-change-me-in-production-please")
DEBUG = env_bool("DJANGO_DEBUG", True)
ALLOWED_HOSTS = env_list("DJANGO_ALLOWED_HOSTS", "localhost,127.0.0.1,0.0.0.0")
# Render o'z domenini shu o'zgaruvchida beradi (masalan, maxzan-api.onrender.com).
if RENDER_HOST := os.environ.get("RENDER_EXTERNAL_HOSTNAME"):
    ALLOWED_HOSTS.append(RENDER_HOST)
CSRF_TRUSTED_ORIGINS = env_list("CSRF_TRUSTED_ORIGINS", "")

INSTALLED_APPS = [
    "django.contrib.admin",
    "django.contrib.auth",
    "django.contrib.contenttypes",
    "django.contrib.sessions",
    "django.contrib.messages",
    "django.contrib.staticfiles",
    "rest_framework",
    "corsheaders",
    "accounts",
    "inventory",
    "sales",
    "insights",
    "advisor",
    "subscriptions",
]

MIDDLEWARE = [
    "django.middleware.security.SecurityMiddleware",
    "corsheaders.middleware.CorsMiddleware",
    "django.contrib.sessions.middleware.SessionMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    "django.contrib.messages.middleware.MessageMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
]

ROOT_URLCONF = "config.urls"

TEMPLATES = [
    {
        "BACKEND": "django.template.backends.django.DjangoTemplates",
        "DIRS": [],
        "APP_DIRS": True,
        "OPTIONS": {
            "context_processors": [
                "django.template.context_processors.request",
                "django.contrib.auth.context_processors.auth",
                "django.contrib.messages.context_processors.messages",
            ],
        },
    },
]

WSGI_APPLICATION = "config.wsgi.application"

# DATABASE_URL berilmasa SQLite ishlatiladi (tez sinash uchun).
# Asosiy baza: postgres://maxzan:maxzan@localhost:5432/maxzan
DATABASES = {
    "default": dj_database_url.config(
        default=f"sqlite:///{BASE_DIR / 'db.sqlite3'}",
        # Dev server har so'rovga yangi thread ochadi; doimiy ulanishlar Postgres limitini to'ldirib qo'yadi.
        conn_max_age=int(os.environ.get("DB_CONN_MAX_AGE", "0")),
    )
}

AUTH_USER_MODEL = "accounts.User"

AUTH_PASSWORD_VALIDATORS = [
    {"NAME": "django.contrib.auth.password_validation.MinimumLengthValidator", "OPTIONS": {"min_length": 6}},
    {"NAME": "django.contrib.auth.password_validation.NumericPasswordValidator"},
]

LANGUAGE_CODE = "uz"
TIME_ZONE = "Asia/Tashkent"
USE_I18N = True
USE_TZ = True

STATIC_URL = "static/"
STATIC_ROOT = BASE_DIR / "staticfiles"

if not DEBUG:
    # Production (Render): siqilgan, hash nomli statik fayllar; HTTPS proksi ortida.
    STORAGES = {
        "default": {"BACKEND": "django.core.files.storage.FileSystemStorage"},
        "staticfiles": {"BACKEND": "whitenoise.storage.CompressedManifestStaticFilesStorage"},
    }
    SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")
    SESSION_COOKIE_SECURE = True
    CSRF_COOKIE_SECURE = True
    # /static/ (admin) ni gunicorn o'zi beradi; SecurityMiddleware'dan keyin turishi kerak.
    MIDDLEWARE.insert(1, "whitenoise.middleware.WhiteNoiseMiddleware")

DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"

REST_FRAMEWORK = {
    "DEFAULT_AUTHENTICATION_CLASSES": [
        "rest_framework_simplejwt.authentication.JWTAuthentication",
    ],
    "DEFAULT_PERMISSION_CLASSES": [
        "rest_framework.permissions.IsAuthenticated",
    ],
    "DEFAULT_PAGINATION_CLASS": "config.pagination.Pagination",
    "PAGE_SIZE": 20,
}

SIMPLE_JWT = {
    # NFR-03: kirish tokeni 15 daqiqa. Frontend muddati tugaganda refresh token bilan o'zi yangilaydi (api.ts).
    "ACCESS_TOKEN_LIFETIME": timedelta(minutes=int(os.environ.get("ACCESS_TOKEN_MINUTES", "15"))),
    "REFRESH_TOKEN_LIFETIME": timedelta(days=30),
    "ROTATE_REFRESH_TOKENS": True,
}

# Frontend dev serveri Vite proxy orqali ishlaydi, shuning uchun CORS faqat
# alohida domen kerak bo'lganda yoqiladi.
CORS_ALLOWED_ORIGINS = env_list("CORS_ALLOWED_ORIGINS", "")

# --- AI maslahatchi -------------------------------------------------------
# Kalitlar faqat .env faylida saqlanadi. Kalit berilmagan provayder o'tkazib yuboriladi;
# hech biri ishlamasa, qoidaga asoslangan tavsiyalar ko'rsatiladi.
def _models(env_name: str, defaults: list[str]) -> list[str]:
    """.env dagi model birinchi sinaladi, keyin standart ro'yxat."""
    first = os.environ.get(env_name, "").strip()
    return ([first] if first else []) + [m for m in defaults if m != first]


# Model nomlari tez-tez o'zgaradi: har provayderga bir nechta nomzod beriladi. Hammasi yo'qolsa,
# provayderning /models ro'yxatidan mosi avtomatik topiladi (advisor/llm.py).
AI_PROVIDERS = [
    {
        "name": "groq",
        "url": "https://api.groq.com/openai/v1/chat/completions",
        "key": os.environ.get("GROQ_API_KEY", ""),
        "models": _models("GROQ_MODEL", ["openai/gpt-oss-120b", "openai/gpt-oss-20b", "qwen/qwen3.8-27b"]),
    },
    {
        "name": "gemini",
        "url": "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions",
        "key": os.environ.get("GEMINI_API_KEY", ""),
        # lite modeli tekin rejada kamroq "band" bo'ladi va tezroq javob beradi
        "models": _models("GEMINI_MODEL", ["gemini-flash-lite-latest", "gemini-flash-latest"]),
    },
    {
        "name": "openrouter",
        "url": "https://openrouter.ai/api/v1/chat/completions",
        "key": os.environ.get("OPENROUTER_API_KEY", ""),
        # openrouter/free: OpenRouter o'zi bo'sh turgan tekin modelni tanlaydi
        "models": _models("OPENROUTER_MODEL", ["openrouter/free", "google/gemma-4-31b-it:free"]),
    },
]
AI_TIMEOUT_SECONDS = float(os.environ.get("AI_TIMEOUT_SECONDS", "8"))
# Xato bergan provayder shuncha soniya chetlab o'tiladi ("band" bo'lsa qayta-qayta urinmaslik uchun).
AI_COOLDOWN_SECONDS = int(os.environ.get("AI_COOLDOWN_SECONDS", "90"))
# Fonda tayyorlangan tavsiyalar shuncha soatdan keyin yangilanadi.
AI_REFRESH_HOURS = float(os.environ.get("AI_REFRESH_HOURS", "3"))
