"""Detection quality, calculated the same way for every model."""
import numpy as np

from shared.model import RansomwareModel

METRICS = ("precision", "recall", "f1", "false_positive_rate")


def balanced_score(metrics: dict[str, float]) -> float:
    """One number from 0 to 1: attacks caught and safe cases left alone, weighted equally."""
    return (metrics["recall"] + 1 - metrics["false_positive_rate"]) / 2


def evaluate(model: RansomwareModel, x: np.ndarray, y: np.ndarray,
             ransomware: np.ndarray | None = None) -> dict[str, float]:
    predicted = model.risk(x) >= 0.5
    actual = y == 1
    tp = int((predicted & actual).sum())
    fp = int((predicted & ~actual).sum())
    fn = int((~predicted & actual).sum())
    tn = int((~predicted & ~actual).sum())
    precision = tp / (tp + fp) if tp + fp else 0.0
    recall = tp / (tp + fn) if tp + fn else 0.0
    result = {
        "precision": precision,
        "recall": recall,
        "f1": 2 * precision * recall / (precision + recall) if precision + recall else 0.0,
        "false_positive_rate": fp / (fp + tn) if fp + tn else 0.0,
    }
    if ransomware is not None and ransomware.any():
        result["ransomware_recall"] = float(predicted[ransomware].mean())
    return result
