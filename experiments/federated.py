"""Compares federated and local-only training over several random datasets.

    python -m experiments.federated

One run can be lucky, so this repeats the comparison with new data and new
starting weights each time, then reports the mean and spread.
"""
import argparse
import json

import numpy as np

from client.features import extract
from coordinator.strategy import federated_average
from experiments import local_only
from shared.config import ROOT
from shared.metrics import METRICS, evaluate
from shared.model import RansomwareModel
from shared.schema import scale
from simulator.generate import CLIENTS, client_windows, test_windows


def to_dataset(windows: list) -> tuple[np.ndarray, np.ndarray]:
    return scale(np.array([extract(e) for _, e in windows])), np.array([y for y, _ in windows])


def run(clients: dict, test: tuple, rounds: int, epochs: int, seed: int) -> dict[str, float]:
    weights = RansomwareModel(seed=seed).get_weights()
    for round_number in range(1, rounds + 1):
        updates = []
        for x, y in clients.values():
            model = RansomwareModel(weights, seed=round_number)
            model.train(x, y, epochs)
            updates.append((model.get_weights(), len(y)))
        weights = federated_average(updates)
    return evaluate(RansomwareModel(weights), *test)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--rounds", type=int, default=15)
    parser.add_argument("--epochs", type=int, default=3)
    parser.add_argument("--repeats", type=int, default=5)
    args = parser.parse_args()

    results: dict[str, list[dict]] = {}
    for seed in range(args.repeats):
        clients = {c: to_dataset(client_windows(c, seed)) for c in CLIENTS}
        test = to_dataset(test_windows(seed))
        results.setdefault("federated", []).append(run(clients, test, args.rounds, args.epochs, seed))
        for client, metrics in local_only.run(clients, test, args.rounds, args.epochs, seed).items():
            results.setdefault(f"{client} alone", []).append(metrics)

    print(f"{'model':<16}" + "".join(f"{m:>24}" for m in METRICS))
    for name, runs in results.items():
        cells = ((np.mean(v), np.std(v)) for v in ([r[m] for r in runs] for m in METRICS))
        print(f"{name:<16}" + "".join(f"{f'{mean:.3f} ± {std:.3f}':>24}" for mean, std in cells))

    output = ROOT / "experiments" / "results" / "comparison.json"
    output.write_text(json.dumps({"settings": vars(args), "results": results}, indent=2), encoding="utf-8")
    print(f"\nSaved {output}")


if __name__ == "__main__":
    main()
