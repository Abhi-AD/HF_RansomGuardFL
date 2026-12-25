"""Scores local activity and raises alerts."""
from dataclasses import dataclass

import numpy as np

from shared.model import RansomwareModel, Weights
from shared.schema import FEATURES, scale

# One odd window is common in normal work, so wait for a second before alerting.
WINDOWS_BEFORE_ALERT = 2


@dataclass
class Alert:
    risk: float
    reasons: list[dict]


class Detector:
    def __init__(self, benign_windows: np.ndarray, threshold: float):
        self._typical = np.median(benign_windows, axis=0)
        self._threshold = threshold
        self._model: RansomwareModel | None = None
        self._streak = 0

    def update_model(self, weights: Weights) -> None:
        self._model = RansomwareModel(weights)

    def score(self, raw: list[float]) -> tuple[float | None, Alert | None]:
        """Score one window. Returns an alert once per incident."""
        if self._model is None:
            return None, None
        x = scale(np.array([raw]))
        risk = float(self._model.risk(x)[0])
        self._streak = self._streak + 1 if risk >= self._threshold else 0
        if self._streak != WINDOWS_BEFORE_ALERT:
            return risk, None
        return risk, Alert(risk, self._reasons(raw, x))

    def _reasons(self, raw: list[float], x: np.ndarray) -> list[dict]:
        """The features that raised the score most.

        Each feature is reset to its normal local value in turn. The bigger the
        fall in the score, the more that feature mattered.
        """
        variants = np.repeat(x, len(FEATURES), axis=0)
        np.fill_diagonal(variants, self._typical)
        drops = _logit(self._model.risk(x)) - _logit(self._model.risk(variants))
        top = [i for i in np.argsort(-drops) if drops[i] > 0 and raw[i] > 0][:3]  # "0 new files" explains nothing
        return [{"feature": FEATURES[i], "value": round(raw[i], 2)} for i in top]


def _logit(p: np.ndarray) -> np.ndarray:
    p = np.clip(p, 1e-9, 1 - 1e-9)
    return np.log(p / (1 - p))
