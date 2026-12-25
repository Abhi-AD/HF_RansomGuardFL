"""Detection quality, calculated the same way for every model."""
import numpy as np

from shared.model import RansomwareModel

METRICS = ("precision", "recall", "f1", "false_positive_rate")


def evaluate(model: RansomwareModel, x: np.ndarray, y: np.ndarray) -> dict[str, float]:
    predicted = model.risk(x) >= 0.5
    actual = y == 1
    tp = int((predicted & actual).sum())
    fp = int((predicted & ~actual).sum())
    fn = int((~predicted & actual).sum())
    tn = int((~predicted & ~actual).sum())
    precision = tp / (tp + fp) if tp + fp else 0.0
    recall = tp / (tp + fn) if tp + fn else 0.0
    return {
        "precision": precision,
        "recall": recall,
        "f1": 2 * precision * recall / (precision + recall) if precision + recall else 0.0,
        "false_positive_rate": fp / (fp + tn) if fp + tn else 0.0,
    }
