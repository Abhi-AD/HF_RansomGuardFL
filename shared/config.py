"""Shared settings, read from environment variables or the .env file."""
from functools import lru_cache
from pathlib import Path

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict

ROOT = Path(__file__).resolve().parent.parent


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=ROOT / ".env", extra="ignore")

    client_token: str = Field(min_length=16)
    host: str = "127.0.0.1"
    port: int = 8000
    database_path: Path = Path("ransomguard.db")
    data_dir: Path = Path("data")
    dataset_path: Path = Path("ML/Dataset/ransom.csv")
    results_dir: Path = Path("ML/results")

    alert_threshold: float = Field(default=0.8, gt=0, lt=1)
    min_clients: int = Field(default=2, ge=2)
    round_timeout_seconds: float = 60
    client_offline_seconds: float = 10
    # Largest allowed change (L2 norm) in one client update. Honest updates stayed
    # under 3.5 when measured, so this leaves room without letting a huge one in.
    max_update_norm: float = 10
    # An update, or a whole round, is refused if it costs this much on the server's check set.
    max_score_drop: float = 0.1

    @property
    def database_file(self) -> Path:
        return ROOT / self.database_path  # an absolute path wins over ROOT

    @property
    def data_root(self) -> Path:
        return ROOT / self.data_dir

    @property
    def dataset_file(self) -> Path:
        return ROOT / self.dataset_path

    @property
    def results_folder(self) -> Path:
        return ROOT / self.results_dir

    @property
    def server_url(self) -> str:
        return f"http://{self.host}:{self.port}"


@lru_cache
def get_settings() -> Settings:
    return Settings()
