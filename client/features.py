"""Turns raw local events into time-window features."""
import csv
from collections.abc import Iterable
from pathlib import Path

import numpy as np

from shared.schema import FEATURES, scale
from simulator.events import EVENT_COLUMNS, Event

HIGH_ENTROPY = 7.2
OFFICE_APPS = {"winword.exe", "excel.exe", "outlook.exe"}
SHELLS = {"powershell.exe", "cmd.exe", "wscript.exe"}


def extract(events: Iterable[Event]) -> list[float]:
    """Raw feature values for one window, in schema order."""
    counts = {"create": 0, "write": 0, "rename": 0, "delete": 0}
    folders: set[str] = set()
    increases: list[float] = []
    high_entropy = changed = suspicious = 0
    for event in events:
        if event.operation == "process_start":
            suspicious += event.parent in OFFICE_APPS and event.process in SHELLS
            continue
        counts[event.operation] += 1
        folders.add(event.path.rpartition("/")[0])
        if event.operation in ("create", "write"):
            changed += 1
            high_entropy += event.entropy_after >= HIGH_ENTROPY
        if event.operation == "write":
            increases.append(max(0.0, event.entropy_after - event.entropy_before))
    values = {
        "files_created": counts["create"],
        "files_written": counts["write"],
        "files_renamed": counts["rename"],
        "files_deleted": counts["delete"],
        "folders_touched": len(folders),
        "entropy_increase": sum(increases) / len(increases) if increases else 0.0,
        "high_entropy_share": high_entropy / changed if changed else 0.0,
        "suspicious_process_starts": suspicious,
    }
    return [float(values[name]) for name in FEATURES]


def load_dataset(path: Path) -> tuple[np.ndarray, np.ndarray]:
    """Read an events file and return scaled features and labels per window."""
    windows: dict[int, tuple[int, list[Event]]] = {}
    with path.open(newline="", encoding="utf-8") as file:
        for row in csv.DictReader(file):
            _, events = windows.setdefault(int(row["window"]), (int(row["label"]), []))
            text = [row[name] for name in EVENT_COLUMNS]
            events.append(Event(*text[:4], float(text[4]), float(text[5])))
    if not windows:
        raise ValueError(f"no events in {path}")
    x = scale(np.array([extract(events) for _, events in windows.values()]))
    y = np.array([label for label, _ in windows.values()])
    return x, y
