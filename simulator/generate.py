"""Creates each client's private data and the shared test set.

    python -m simulator.generate --force
"""
import argparse
import csv
from pathlib import Path
from random import Random

from shared.config import ROOT
from simulator.benign import PROFILES, benign_window
from simulator.events import EVENT_COLUMNS, Event
from simulator.ransomware_like import ATTACKS, attack_window

# Each client has its own workload and has only ever seen one kind of attack.
CLIENTS = {
    "client_1": ("office", "rename_burst"),
    "client_2": ("developer", "in_place"),
    "client_3": ("file_server", "copy_delete"),
}
TRAIN_WINDOWS = 400
TEST_WINDOWS_PER_PROFILE = 300
ATTACK_SHARE = 0.3

Window = tuple[int, list[Event]]  # label (1 = ransomware-like), events


def client_windows(client_id: str, seed: int = 7) -> list[Window]:
    profile, attack = CLIENTS[client_id]
    rng = Random(f"{seed}-{client_id}")
    return [_window(profile, (attack,), rng) for _ in range(TRAIN_WINDOWS)]


def test_windows(seed: int = 7) -> list[Window]:
    """Every workload with every attack. No client trains on this."""
    rng = Random(f"{seed}-test")
    return [_window(p, ATTACKS, rng) for p in PROFILES for _ in range(TEST_WINDOWS_PER_PROFILE)]


def check_windows() -> list[Window]:
    """Like the test set but drawn separately, for the server to check updates with."""
    return test_windows(seed=11)


def _window(profile: str, attacks: tuple[str, ...], rng: Random) -> Window:
    if rng.random() < ATTACK_SHARE:
        return 1, attack_window(rng.choice(attacks), profile, rng)
    return 0, benign_window(profile, rng)


def write_events(path: Path, windows: list[Window]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary = path.with_suffix(".tmp")
    with temporary.open("w", newline="", encoding="utf-8") as file:
        writer = csv.writer(file)
        writer.writerow(("window", "label", *EVENT_COLUMNS))
        for number, (label, events) in enumerate(windows):
            writer.writerows((number, label, *event.row()) for event in events)
    temporary.replace(path)  # never leave a half-written dataset


def generate(data_root: Path, force: bool = False) -> None:
    targets = {data_root / c / "events.csv": lambda c=c: client_windows(c) for c in CLIENTS}
    targets[data_root / "test" / "events.csv"] = test_windows
    for path, make in targets.items():
        if force or not path.exists():
            write_events(path, make())
            print(f"Created {path}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--force", action="store_true", help="replace existing data")
    generate(ROOT / "data", parser.parse_args().force)
