"""Splits the labelled file dataset between the machines, a check set and a test set.

One CSV stands in for data that, in real use, each organisation would hold
itself. The split is by file hash: the dataset repeats files, and a file must
never be in both training and testing.
"""
import csv
from functools import lru_cache
from pathlib import Path

import numpy as np

from shared.filefeatures import encode, values

# Every machine sees safe files, but only one kind of attack.
FAMILIES = {
    "client_1": ("Ransomware",),
    "client_2": ("RAT",),
    "client_3": ("Stealer", "Trojan"),
}
TEST_SHARE = 0.2
CHECK_SHARE = 0.1  # the server uses these to check updates
SPLIT_SEED = 7


@lru_cache(maxsize=2)
def _split(path: Path) -> tuple[list[dict], list[dict], list[dict]]:
    """(training rows, check rows, test rows), one row per distinct file."""
    if not path.is_file():
        raise FileNotFoundError(f"The file dataset is missing: {path}")
    with path.open(newline="", encoding="utf-8") as file:
        unique: dict[str, dict] = {}
        for row in csv.DictReader(file):
            unique.setdefault(row["md5"], row)
    rows = list(unique.values())
    order = np.random.default_rng(SPLIT_SEED).permutation(len(rows))
    held_out = int(len(rows) * TEST_SHARE)
    checked = held_out + int(len(rows) * CHECK_SHARE)
    return tuple([rows[i] for i in part]
                 for part in (order[checked:], order[held_out:checked], order[:held_out]))


def _arrays(rows: list[dict]) -> tuple[np.ndarray, np.ndarray]:
    x = encode(np.array([values(row) for row in rows]))
    y = np.array([int(row["Category"] != "Benign") for row in rows])
    return x, y


def client_files(path: Path, client_id: str) -> tuple[np.ndarray, np.ndarray]:
    """One machine's private training files."""
    train = _split(path)[0]
    safe = [row for row in train if row["Category"] == "Benign"]
    share = list(FAMILIES).index(client_id)
    attacks = [row for row in train if row["Category"] in FAMILIES[client_id]]
    return _arrays(safe[share :: len(FAMILIES)] + attacks)


def held_out_rows(path: Path) -> list[dict]:
    return _split(path)[2]


def check_files(path: Path) -> tuple[np.ndarray, np.ndarray]:
    """Files only the server uses, to check updates. Separate from the test files."""
    return _arrays(_split(path)[1])


def held_out_files(path: Path) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    """Files no machine trains on: inputs, labels and which ones are ransomware."""
    rows = held_out_rows(path)
    return (*_arrays(rows), np.array([row["Category"] == "Ransomware" for row in rows]))
