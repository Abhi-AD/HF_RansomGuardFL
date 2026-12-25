"""Trains the model on local data."""
from dataclasses import dataclass, field

import numpy as np

from shared.metrics import evaluate
from shared.model import RansomwareModel, Weights


@dataclass
class LocalTrainer:
    """Trains this client's part of the global model.

    It also trains a second model that never sees the other clients' updates.
    Both get the same starting weights and the same number of epochs, which
    makes that model a fair "learning alone" baseline.
    """

    x: np.ndarray
    y: np.ndarray
    x_test: np.ndarray
    y_test: np.ndarray
    kind: str = "activity"
    ransomware_test: np.ndarray | None = None
    _run_id: int | None = None
    _alone: Weights = field(default_factory=list)

    def train_round(
        self, run_id: int, round_number: int, global_weights: Weights, epochs: int
    ) -> tuple[Weights, dict[str, float]]:
        """Return the updated weights and the baseline's test metrics."""
        if run_id != self._run_id:
            self._run_id, self._alone = run_id, global_weights
        update = self._fit(global_weights, epochs, round_number)
        self._alone = self._fit(self._alone, epochs, round_number)
        baseline = evaluate(RansomwareModel(self._alone, kind=self.kind), self.x_test,
                            self.y_test, self.ransomware_test)
        return update, baseline

    def _fit(self, weights: Weights, epochs: int, seed: int) -> Weights:
        model = RansomwareModel(weights, seed=seed, kind=self.kind)
        model.train(self.x, self.y, epochs)
        return model.get_weights()
