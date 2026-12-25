"""Baseline: each client trains alone."""
from shared.metrics import evaluate
from shared.model import RansomwareModel


def run(clients: dict, test: tuple, rounds: int, epochs: int, seed: int) -> dict[str, dict]:
    results = {}
    for client_id, (x, y) in clients.items():
        weights = RansomwareModel(seed=seed).get_weights()
        for round_number in range(1, rounds + 1):
            model = RansomwareModel(weights, seed=round_number)
            model.train(x, y, epochs)
            weights = model.get_weights()
        results[client_id] = evaluate(RansomwareModel(weights), *test)
    return results
