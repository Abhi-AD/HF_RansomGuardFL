"""FedAvg aggregation and validation of client updates."""
import numpy as np

from shared.model import Weights, from_json


class RejectedUpdate(ValueError):
    """The update is unsafe to include in the global model."""


def validate_update(data: list, global_weights: Weights, max_norm: float,
                    kind: str = "activity") -> Weights:
    try:
        weights = from_json(data, kind)
    except ValueError as error:
        raise RejectedUpdate(str(error)) from error
    change = np.sqrt(sum(((new - old) ** 2).sum() for new, old in zip(weights, global_weights)))
    if change > max_norm:
        raise RejectedUpdate(f"update changed the model too much ({change:.1f} > {max_norm:g})")
    return weights


def federated_average(updates: list[tuple[Weights, int]]) -> Weights:
    """Average the weights, counting clients with more examples more heavily."""
    if not updates:
        raise ValueError("no updates to average")
    total = sum(count for _, count in updates)
    layers = zip(*(weights for weights, _ in updates), strict=True)
    counts = [count for _, count in updates]
    return [sum(w * (n / total) for w, n in zip(layer, counts)) for layer in layers]
