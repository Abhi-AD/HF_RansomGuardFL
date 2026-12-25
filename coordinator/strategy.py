"""FedAvg aggregation and validation of client updates."""
from collections.abc import Callable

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


def capped_counts(counts: dict[str, int]) -> dict[str, int]:
    """Example counts are the client's own claim, so none may weigh more than the middle one."""
    middle = int(np.median(list(counts.values())))
    return {client: min(count, middle) for client, count in counts.items()}


def checked_average(updates: dict[str, tuple[Weights, int]], score: Callable[[Weights], float],
                    max_drop: float, min_clients: int) -> tuple[Weights | None, list[str]]:
    """Average the updates, leaving out any that makes the result clearly worse.

    Returns the combined weights and the clients left out. The weights are None
    if too few updates remain to make a model.
    """
    counts = capped_counts({client: count for client, (_, count) in updates.items()})
    kept = {client: (weights, counts[client]) for client, (weights, _) in updates.items()}
    left_out: list[str] = []
    while True:
        combined = federated_average(list(kept.values()))
        if len(kept) < 2:
            break
        without = {client: score(federated_average([u for c, u in kept.items() if c != client]))
                   for client in kept}
        worst = max(without, key=without.get)
        if without[worst] - score(combined) <= max_drop:
            break
        del kept[worst]
        left_out.append(worst)
    return (combined if len(kept) >= min_clients else None), left_out


def federated_average(updates: list[tuple[Weights, int]]) -> Weights:
    """Average the weights, counting clients with more examples more heavily."""
    if not updates:
        raise ValueError("no updates to average")
    total = sum(count for _, count in updates)
    layers = zip(*(weights for weights, _ in updates), strict=True)
    counts = [count for _, count in updates]
    return [sum(w * (n / total) for w, n in zip(layer, counts)) for layer in layers]
