"""The model definition. FedAvg needs the same architecture on every client."""
import warnings

import numpy as np
from sklearn.neural_network import MLPClassifier

from shared.schema import FEATURES

HIDDEN_UNITS = 16
Weights = list[np.ndarray]

# Order used everywhere: hidden weights, output weights, hidden bias, output bias.
WEIGHT_SHAPES = (
    (len(FEATURES), HIDDEN_UNITS),
    (HIDDEN_UNITS, 1),
    (HIDDEN_UNITS,),
    (1,),
)


class RansomwareModel:
    """A small neural network: 8 features, 16 hidden units, 1 risk score."""

    def __init__(self, weights: Weights | None = None, seed: int = 0):
        self._net = MLPClassifier(
            hidden_layer_sizes=(HIDDEN_UNITS,),
            solver="sgd",
            learning_rate_init=0.05,
            batch_size=32,
            random_state=seed,
        )
        # scikit-learn creates the weights on the first fit, so fit two dummy rows.
        with warnings.catch_warnings():
            warnings.simplefilter("ignore")
            self._net.partial_fit(np.zeros((2, len(FEATURES))), [0, 1], classes=[0, 1])
        if weights is not None:
            for current, new in zip(self._parameters(), weights, strict=True):
                current[...] = new

    def _parameters(self) -> Weights:
        return [*self._net.coefs_, *self._net.intercepts_]

    def get_weights(self) -> Weights:
        return [w.copy() for w in self._parameters()]

    def train(self, x: np.ndarray, y: np.ndarray, epochs: int) -> None:
        for _ in range(epochs):
            self._net.partial_fit(x, y)

    def risk(self, x: np.ndarray) -> np.ndarray:
        """Probability from 0 to 1 that each window is ransomware-like."""
        return self._net.predict_proba(x)[:, 1]


def to_json(weights: Weights) -> list:
    return [w.tolist() for w in weights]


def from_json(data: list) -> Weights:
    """Parse weights from JSON, rejecting wrong shapes and non-finite values."""
    if not isinstance(data, list) or len(data) != len(WEIGHT_SHAPES):
        raise ValueError(f"expected {len(WEIGHT_SHAPES)} weight arrays")
    weights = []
    for item, shape in zip(data, WEIGHT_SHAPES):
        try:
            array = np.asarray(item, dtype=float)
        except (TypeError, ValueError) as error:
            raise ValueError("weights must be numbers") from error
        if array.shape != shape:
            raise ValueError(f"expected weight shape {shape}, got {array.shape}")
        if not np.isfinite(array).all():
            raise ValueError("weights must be finite")
        weights.append(array)
    return weights
