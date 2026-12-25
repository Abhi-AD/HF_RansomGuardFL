"""Generates normal activity records for three kinds of machine.

These are made-up records. No files are touched.
"""
from random import Random

from simulator.events import Event

PROFILES = ("office", "developer", "file_server")


def benign_window(profile: str, rng: Random) -> list[Event]:
    return {"office": _office, "developer": _developer, "file_server": _file_server}[profile](rng)


def _office(rng: Random) -> list[Event]:
    count = rng.randint(40, 120) if rng.random() < 0.08 else rng.randint(1, 25)
    events = []
    for _ in range(count):
        operation = rng.choices(("write", "create", "rename", "delete"), (70, 15, 10, 5))[0]
        # .docx and .xlsx files are compressed, so their entropy is already high.
        entropy = rng.uniform(6.5, 7.8) if rng.random() < 0.4 else rng.uniform(3, 5.5)
        path = f"C:/Users/staff/Documents/folder{rng.randint(1, 6)}/file{rng.randint(1, 300)}.docx"
        events.append(Event(operation, path, "winword.exe", "explorer.exe",
                            entropy, entropy + rng.uniform(-0.3, 0.3)))
    if rng.random() < 0.02:  # a legitimate macro
        events.append(Event("process_start", "", "powershell.exe", "winword.exe", 0, 0))
    return events


def _developer(rng: Random) -> list[Event]:
    building = rng.random() < 0.35
    events = []
    for _ in range(rng.randint(80, 450) if building else rng.randint(2, 40)):
        weights = (45, 40, 3, 12) if building else (80, 10, 5, 5)
        operation = rng.choices(("write", "create", "rename", "delete"), weights)[0]
        entropy = rng.uniform(4, 6.5)
        path = f"D:/code/app/module{rng.randint(1, 60 if building else 8)}/f{rng.randint(1, 900)}.js"
        events.append(Event(operation, path, "node.exe", "code.exe",
                            entropy, entropy + rng.uniform(-0.5, 0.8)))
    return events


def _file_server(rng: Random) -> list[Event]:
    job = rng.choices(("shared_edits", "backup", "archive_move"), (65, 20, 15))[0]
    events = []
    if job == "backup":  # new compressed files: high entropy, nothing overwritten
        for _ in range(rng.randint(20, 150)):
            events.append(Event("create", f"E:/backup/set{rng.randint(1, 40)}/b{rng.randint(1, 999)}.zip",
                                "backup.exe", "services.exe", 0, rng.uniform(7.4, 7.99)))
        return events
    count = rng.randint(30, 200) if job == "archive_move" else rng.randint(5, 60)
    for _ in range(count):
        weights = (5, 5, 80, 10) if job == "archive_move" else (65, 20, 8, 7)
        operation = rng.choices(("write", "create", "rename", "delete"), weights)[0]
        entropy = rng.uniform(3, 7.7)
        events.append(Event(operation, f"E:/shares/team{rng.randint(1, 50)}/f{rng.randint(1, 999)}.pdf",
                            "system", "services.exe", entropy, entropy + rng.uniform(-0.3, 0.3)))
    return events
