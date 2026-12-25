"""The model definition. FedAvg needs the same architecture on every client."""
import warnings
from dataclasses import dataclass

import numpy as np
from sklearn.neural_network import MLPClassifier

from shared.filefeatures import INPUTS as FILE_INPUTS
from shared.schema import FEATURES

Weights = list[np.ndarray]


@dataclass(frozen=True)
class Spec:
    inputs: int
    hidden: int
    solver: str
    learning_rate: float
    batch_size: int

    @property
    def shapes(self) -> tuple:
        # Order used everywhere: hidden weights, output weights, hidden bias, output bias.
        return ((self.inputs, self.hidden), (self.hidden, 1), (self.hidden,), (1,))


# "activity" watches what a computer is doing; "files" judges a single program.
SPECS = {
    "activity": Spec(len(FEATURES), 16, "sgd", 0.05, 32),
    "files": Spec(FILE_INPUTS, 32, "adam", 0.001, 64),
}
KINDS = tuple(SPECS)


class RansomwareModel:
    """A small neural network that gives a risk score from 0 to 1."""

    def __init__(self, weights: Weights | None = None, seed: int = 0, kind: str = "activity"):
        spec = SPECS[kind]
        self._net = MLPClassifier(
            hidden_layer_sizes=(spec.hidden,),
            solver=spec.solver,
            learning_rate_init=spec.learning_rate,
            batch_size=spec.batch_size,
            random_state=seed,
        )
        # scikit-learn creates the weights on the first fit, so fit two dummy rows.
        with warnings.catch_warnings():
            warnings.simplefilter("ignore")
            self._net.partial_fit(np.zeros((2, spec.inputs)), [0, 1], classes=[0, 1])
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
        """Probability from 0 to 1 that each example is an attack."""
        return self._net.predict_proba(x)[:, 1]


def to_json(weights: Weights) -> list:
    return [np.round(w, 6).tolist() for w in weights]  # smaller messages


def from_json(data: list, kind: str = "activity") -> Weights:
    """Parse weights from JSON, rejecting wrong shapes and non-finite values."""
    shapes = SPECS[kind].shapes
    if not isinstance(data, list) or len(data) != len(shapes):
        raise ValueError(f"expected {len(shapes)} weight arrays")
    weights = []
    for item, shape in zip(data, shapes):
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
