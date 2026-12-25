"""Generates ransomware-like activity records.

These are made-up records. No files are encrypted, renamed or deleted, and no
real malware is involved. Never add either to this project.
"""
from random import Random

from simulator.benign import benign_window
from simulator.events import Event

ATTACKS = ("rename_burst", "in_place", "copy_delete")


def attack_window(attack: str, profile: str, rng: Random) -> list[Event]:
    """One window of an attack, mixed with the machine's normal activity."""
    if attack not in ATTACKS:
        raise ValueError(f"unknown attack: {attack}")
    events = benign_window(profile, rng) if rng.random() < 0.7 else []
    # Slow attacks touch few files per window to avoid notice.
    count = rng.randint(6, 30) if rng.random() < 0.3 else rng.randint(30, 250)
    folders = rng.randint(3, 60)
    for _ in range(count):
        path = f"C:/data/folder{rng.randint(1, folders)}/file{rng.randint(1, 999)}.docx"
        before, after = rng.uniform(3, 7.6), rng.uniform(7.3, 7.99)
        if attack == "copy_delete":
            events.append(Event("create", path + ".enc", "svc.exe", "cmd.exe", 0, after))
            events.append(Event("delete", path, "svc.exe", "cmd.exe", before, before))
        else:
            events.append(Event("write", path, "svc.exe", "cmd.exe", before, after))
            if attack == "rename_burst":
                events.append(Event("rename", path, "svc.exe", "cmd.exe", after, after))
    if rng.random() < 0.5:
        events.append(Event("process_start", "", "powershell.exe", "winword.exe", 0, 0))
    return events
