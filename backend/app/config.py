import os
from pathlib import Path
from dotenv import load_dotenv

ENV_PATH = Path(__file__).resolve().parent.parent / ".env"
load_dotenv(dotenv_path=ENV_PATH)


class Settings:
    PROJECT_NAME: str = "MediConnect API"
    VERSION: str = "1.0.0"
    DATABASE_URL: str = os.getenv("DATABASE_URL", "").strip() or "sqlite:///./mediconnect.db"
    JWT_SECRET_KEY: str = os.getenv("JWT_SECRET_KEY", "mediconnect-dev-secret-key-2026")
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60 * 24
    ALLOWED_ORIGINS: list[str] = [
        o.strip()
        for o in os.getenv("ALLOWED_ORIGINS", "http://localhost:3000,http://127.0.0.1:3000").split(",")
        if o.strip()
    ]
    UPLOAD_DIR: Path = Path(os.getenv("UPLOAD_DIR", "uploads"))


settings = Settings()
settings.UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
