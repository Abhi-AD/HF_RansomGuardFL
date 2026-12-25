"""The research model from ML/src/04_federated_learning.ipynb, run without PyTorch.

`ML/src/06_export_dashboard.py` writes the two files read here. The model is a
small network over 68 header and sandbox numbers, trained with FedAvg.
"""
import csv
from pathlib import Path

import numpy as np

MODEL_FILE = "ml1_model.npz"
REPORT_FILE = "ml1_report.json"


def number(text: str) -> float:
    """What pandas makes of a cell: a number, or nothing."""
    try:
        value = float(text)
    except (TypeError, ValueError):
        return np.nan
    return value if np.isfinite(value) else np.nan


def forward(x: np.ndarray, weights: list[np.ndarray]) -> np.ndarray:
    """The chance each scaled row is malware: two ReLU layers, then a sigmoid."""
    first, first_bias, second, second_bias, last, last_bias = weights
    hidden = np.maximum(x @ first.T + first_bias, 0)
    hidden = np.maximum(hidden @ second.T + second_bias, 0)
    logits = (hidden @ last.T + last_bias)[:, 0]
    return 1 / (1 + np.exp(-np.clip(logits, -60, 60)))


class ResearchModel:
    def __init__(self, folder: Path):
        with np.load(folder / MODEL_FILE, allow_pickle=False) as saved:
            self.features = [str(name) for name in saved["features"]]
            self.weights = [saved[f"weight_{i}"] for i in range(6)]
            self.median, self.mean, self.scale = saved["median"], saved["mean"], saved["scale"]
            self._learned = set(saved["learned"].tolist())  # MD5 of training files

    def judge(self, row: dict) -> dict:
        """A verdict on one full dataset record."""
        raw = np.array([number(row.get(name)) for name in self.features])
        filled = np.where(np.isnan(raw), self.median, raw)
        risk = float(forward(((filled - self.mean) / self.scale)[None, :], self.weights)[0])
        return {"risk": risk, "dangerous": risk >= 0.5, "learned_from_it": row.get("md5") in self._learned}


def read_table(path: Path) -> tuple[list[str], list[list[str]]]:
    with path.open(newline="", encoding="utf-8") as file:
        reader = csv.reader(file)
        return next(reader), list(reader)
