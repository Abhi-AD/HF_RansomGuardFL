"""SQLite access.

Each call opens a short-lived connection, because FastAPI runs requests on
several threads and SQLite connections should not be shared between them.
All SQL lives here, and values are always passed as parameters.
"""
import json
import sqlite3
from collections.abc import Iterator
from contextlib import contextmanager
from pathlib import Path

SCHEMA_VERSION = 2  # 2: two models per round, and a file count per client

SCHEMA = """
CREATE TABLE IF NOT EXISTS clients (
    id           TEXT PRIMARY KEY,
    profile      TEXT NOT NULL,
    raw_bytes    INTEGER NOT NULL,
    windows      INTEGER NOT NULL,
    files        INTEGER NOT NULL,
    created_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);
CREATE TABLE IF NOT EXISTS runs (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    total_rounds INTEGER NOT NULL,
    epochs       INTEGER NOT NULL,
    status       TEXT NOT NULL CHECK (status IN ('running', 'completed', 'failed')),
    message      TEXT,
    started_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
    finished_at  TEXT
);
CREATE TABLE IF NOT EXISTS rounds (
    run_id       INTEGER NOT NULL REFERENCES runs(id) ON DELETE CASCADE,
    number       INTEGER NOT NULL,
    metrics      TEXT NOT NULL,
    weights      TEXT NOT NULL,
    PRIMARY KEY (run_id, number)
);
CREATE TABLE IF NOT EXISTS updates (
    run_id       INTEGER NOT NULL REFERENCES runs(id) ON DELETE CASCADE,
    round        INTEGER NOT NULL,
    client_id    TEXT NOT NULL REFERENCES clients(id),
    bytes_sent   INTEGER NOT NULL,
    baseline     TEXT,
    rejected     TEXT,
    PRIMARY KEY (run_id, round, client_id)
);
CREATE TABLE IF NOT EXISTS alerts (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    client_id    TEXT NOT NULL REFERENCES clients(id),
    risk         REAL NOT NULL,
    reasons      TEXT NOT NULL,
    simulated    INTEGER NOT NULL,
    reviewed     INTEGER NOT NULL DEFAULT 0,
    created_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);
"""


class Database:
    def __init__(self, path: Path):
        self._path = path

    def initialize(self) -> None:
        """Create the file and tables if needed. Safe to call on every start."""
        self._path.parent.mkdir(parents=True, exist_ok=True)
        self._set_aside_version_1()
        with self._connect() as db:
            version = db.execute("PRAGMA user_version").fetchone()[0]
            if version not in (0, SCHEMA_VERSION):
                raise RuntimeError(
                    f"{self._path} uses schema version {version}, but this code needs "
                    f"{SCHEMA_VERSION}. Rename the file to start with a new database."
                )
            db.execute("PRAGMA journal_mode = WAL")  # readers don't block the writer
            db.executescript(SCHEMA)
            db.execute(f"PRAGMA user_version = {SCHEMA_VERSION}")
            # A run can't survive a restart, because its progress is in memory.
            db.execute(
                "UPDATE runs SET status = 'failed', message = 'The server stopped during training' "
                "WHERE status = 'running'"
            )

    def _set_aside_version_1(self) -> None:
        """Version 1 can't hold the new results. Keep it as a backup and start fresh."""
        if not self._path.is_file():
            return
        with self._connect() as db:
            if db.execute("PRAGMA user_version").fetchone()[0] != 1:
                return
            db.execute("PRAGMA wal_checkpoint(TRUNCATE)")
        backup = self._path.with_name(self._path.name + ".v1.bak")
        self._path.replace(backup)
        for suffix in ("-wal", "-shm"):
            self._path.with_name(self._path.name + suffix).unlink(missing_ok=True)
        print(f"Kept the old database as {backup.name} and created a new one")

    @contextmanager
    def _connect(self) -> Iterator[sqlite3.Connection]:
        db = sqlite3.connect(self._path, timeout=10)
        try:
            db.row_factory = sqlite3.Row
            db.execute("PRAGMA foreign_keys = ON")  # off by default in SQLite
            with db:  # commit on success, roll back on error
                yield db
        finally:
            db.close()

    # Clients
    def save_client(self, client_id: str, profile: str, raw_bytes: int, windows: int,
                    files: int) -> None:
        with self._connect() as db:
            db.execute(
                "INSERT INTO clients (id, profile, raw_bytes, windows, files) VALUES (?, ?, ?, ?, ?) "
                "ON CONFLICT (id) DO UPDATE SET profile = excluded.profile, "
                "raw_bytes = excluded.raw_bytes, windows = excluded.windows, "
                "files = excluded.files",
                (client_id, profile, raw_bytes, windows, files),
            )

    def clients(self) -> list[dict]:
        with self._connect() as db:
            rows = db.execute(
                "SELECT c.id, c.profile, c.raw_bytes, c.windows, c.files, "
                "COALESCE((SELECT SUM(bytes_sent) FROM updates WHERE client_id = c.id AND run_id = "
                "(SELECT MAX(id) FROM runs)), 0) AS bytes_sent FROM clients c ORDER BY c.id"
            )
            return [dict(row) for row in rows]

    # Training
    def create_run(self, total_rounds: int, epochs: int) -> int:
        with self._connect() as db:
            return db.execute(
                "INSERT INTO runs (total_rounds, epochs, status) VALUES (?, ?, 'running')",
                (total_rounds, epochs),
            ).lastrowid

    def finish_run(self, run_id: int, status: str, message: str | None = None) -> None:
        with self._connect() as db:
            db.execute(
                "UPDATE runs SET status = ?, message = ?, "
                "finished_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now') WHERE id = ?",
                (status, message, run_id),
            )

    def save_update(self, run_id: int, round_number: int, client_id: str, bytes_sent: int,
                    baseline: dict | None, rejected: str | None) -> None:
        with self._connect() as db:
            db.execute(
                "INSERT INTO updates (run_id, round, client_id, bytes_sent, baseline, rejected) "
                "VALUES (?, ?, ?, ?, ?, ?)",
                (run_id, round_number, client_id, bytes_sent,
                 json.dumps(baseline) if baseline else None, rejected),
            )

    def reject_update(self, run_id: int, round_number: int, client_id: str, reason: str) -> None:
        with self._connect() as db:
            db.execute("UPDATE updates SET rejected = ? WHERE run_id = ? AND round = ? AND client_id = ?",
                       (reason, run_id, round_number, client_id))

    def save_round(self, run_id: int, number: int, metrics: dict, weights: dict) -> None:
        with self._connect() as db:
            db.execute(
                "INSERT INTO rounds (run_id, number, metrics, weights) VALUES (?, ?, ?, ?)",
                (run_id, number, json.dumps(metrics), json.dumps(weights)),
            )
            # Only the newest weights are ever used, and they are large.
            db.execute("UPDATE rounds SET weights = '{}' WHERE run_id = ? AND number < ?",
                       (run_id, number))

    def latest_run(self) -> dict | None:
        """The newest run with per-round metrics, without the model weights."""
        with self._connect() as db:
            run = db.execute("SELECT * FROM runs ORDER BY id DESC LIMIT 1").fetchone()
            if run is None:
                return None
            rounds = {
                row["number"]: {"number": row["number"], "federated": json.loads(row["metrics"]),
                                "alone": {}, "rejected": {}}
                for row in db.execute(
                    "SELECT number, metrics FROM rounds WHERE run_id = ? ORDER BY number", (run["id"],))
            }
            for row in db.execute("SELECT * FROM updates WHERE run_id = ?", (run["id"],)):
                if row["round"] not in rounds:
                    continue  # this round is still being collected
                if row["rejected"]:
                    rounds[row["round"]]["rejected"][row["client_id"]] = row["rejected"]
                else:
                    rounds[row["round"]]["alone"][row["client_id"]] = json.loads(row["baseline"])
            return {**dict(run), "rounds": list(rounds.values())}

    def latest_model(self) -> tuple[str, dict] | None:
        """The version and weights of the newest model from a completed run."""
        with self._connect() as db:
            row = db.execute(
                "SELECT r.run_id, r.number, r.weights FROM rounds r JOIN runs ON runs.id = r.run_id "
                "WHERE runs.status = 'completed' ORDER BY r.run_id DESC, r.number DESC LIMIT 1"
            ).fetchone()
        return (f"{row['run_id']}.{row['number']}", json.loads(row["weights"])) if row else None

    # Alerts
    def save_alert(self, client_id: str, risk: float, reasons: list[dict], simulated: bool) -> None:
        with self._connect() as db:
            db.execute(
                "INSERT INTO alerts (client_id, risk, reasons, simulated) VALUES (?, ?, ?, ?)",
                (client_id, risk, json.dumps(reasons), simulated),
            )

    def alerts(self, limit: int = 20) -> list[dict]:
        with self._connect() as db:
            rows = db.execute("SELECT * FROM alerts ORDER BY id DESC LIMIT ?", (limit,)).fetchall()
        return [
            {**dict(row), "reasons": json.loads(row["reasons"]),
             "simulated": bool(row["simulated"]), "reviewed": bool(row["reviewed"])}
            for row in rows
        ]

    def alerts_since(self, start: str) -> list[dict]:
        """Every alert from `start` on, an ISO time like the ones stored."""
        with self._connect() as db:
            rows = db.execute("SELECT * FROM alerts WHERE created_at >= ?", (start,)).fetchall()
        return [{**dict(row), "reasons": json.loads(row["reasons"])} for row in rows]

    def open_alerts(self) -> int:
        with self._connect() as db:
            return db.execute("SELECT COUNT(*) FROM alerts WHERE reviewed = 0").fetchone()[0]

    def review_alert(self, alert_id: int) -> bool:
        with self._connect() as db:
            return db.execute("UPDATE alerts SET reviewed = 1 WHERE id = ?", (alert_id,)).rowcount == 1
