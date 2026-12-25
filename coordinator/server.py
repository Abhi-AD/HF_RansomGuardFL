"""Runs the training rounds.

Clients poll the coordinator, so they never need an open port. The state of the
current round is held in memory behind one lock; finished rounds are in SQLite.
"""
import time
from dataclasses import dataclass, field
from threading import RLock

from api.db import Database
from coordinator.strategy import RejectedUpdate, checked_average, validate_update
from shared.config import Settings
from shared.metrics import balanced_score, evaluate
from shared.model import KINDS, RansomwareModel, Weights, to_json

Bundle = dict[str, Weights]  # one set of weights for each model
MODEL_NAMES = {"activity": "activity monitor", "files": "file scanner"}


class CoordinatorError(Exception):
    """The request can't be carried out right now."""


class UnknownClient(CoordinatorError):
    pass


@dataclass
class ClientState:
    last_seen: float
    risk: float | None = None
    pending_attack: str | None = None


@dataclass
class Run:
    id: int
    total_rounds: int
    epochs: int
    participants: set[str]
    weights: Bundle
    round: int = 1
    deadline: float = 0
    responded: set[str] = field(default_factory=set)
    accepted: dict[str, tuple[Bundle, dict[str, int]]] = field(default_factory=dict)
    best: dict[str, float] = field(default_factory=dict)  # best check score so far


class Coordinator:
    def __init__(self, database: Database, test_data: dict[str, tuple],
                 check_data: dict[str, tuple], settings: Settings, clock=time.monotonic):
        self._db = database
        self._test = test_data
        self._check = check_data
        self._settings = settings
        self._clock = clock
        self._lock = RLock()
        self._clients: dict[str, ClientState] = {}
        self._run: Run | None = None
        self._model = database.latest_model()

    # Called by clients
    def register(self, client_id: str, profile: str, raw_bytes: int, windows: int,
                 files: int) -> None:
        with self._lock:
            self._db.save_client(client_id, profile, raw_bytes, windows, files)
            self._clients[client_id] = ClientState(last_seen=self._clock())

    def heartbeat(self, client_id: str, risk: float | None) -> dict:
        """Record that the client is alive and tell it what to do next."""
        with self._lock:
            client = self._client(client_id)
            client.last_seen, client.risk = self._clock(), risk
            self._check_deadline()
            task: dict = {"model_version": self._model[0] if self._model else None}
            run = self._run
            if run and client_id in run.participants and client_id not in run.responded:
                return task | {"action": "train", "run_id": run.id, "round": run.round,
                               "epochs": run.epochs, "weights": _bundle_json(run.weights)}
            if client.pending_attack:
                attack, client.pending_attack = client.pending_attack, None
                return task | {"action": "simulate", "attack": attack}
            return task | {"action": "wait"}

    def submit(self, client_id: str, run_id: int, round_number: int, weights: dict,
               examples: dict, baseline: dict, bytes_sent: int) -> str | None:
        """Add a client's update to the round. Returns the reason if it is rejected."""
        with self._lock:
            self._client(client_id).last_seen = self._clock()
            run = self._run
            if (run is None or (run.id, run.round) != (run_id, round_number)
                    or client_id not in run.participants or client_id in run.responded):
                raise CoordinatorError("This update is late, repeated or was not requested")
            rejected = None
            try:
                update = {kind: validate_update(weights.get(kind), run.weights[kind],
                                                self._settings.max_update_norm, kind)
                          for kind in KINDS}
                run.accepted[client_id] = (update, examples)
            except RejectedUpdate as error:
                rejected = str(error)
            run.responded.add(client_id)
            self._db.save_update(run.id, run.round, client_id, bytes_sent,
                                 None if rejected else baseline, rejected)
            if run.responded == run.participants:
                self._close_round()
            return rejected

    def model(self) -> tuple[str, dict]:
        with self._lock:
            if self._model is None:
                raise CoordinatorError("No model has been trained yet")
            return self._model

    def alert(self, client_id: str, risk: float, reasons: list[dict], simulated: bool) -> None:
        with self._lock:
            self._client(client_id)
            self._db.save_alert(client_id, risk, reasons, simulated)

    # Called by the dashboard
    def start(self, rounds: int, epochs: int) -> int:
        with self._lock:
            self._check_deadline()
            if self._run:
                raise CoordinatorError("Training is already running")
            participants = {c for c in self._clients if self._is_online(c)}
            needed = self._settings.min_clients
            if len(participants) < needed:
                raise CoordinatorError(
                    f"Training needs at least {needed} machines online, and {len(participants)} are")
            run_id = self._db.create_run(rounds, epochs)
            self._run = Run(run_id, rounds, epochs, participants,
                            {kind: RansomwareModel(seed=run_id, kind=kind).get_weights()
                             for kind in KINDS})
            self._set_deadline()
            return run_id

    def simulate(self, client_id: str, attack: str) -> None:
        with self._lock:
            client = self._client(client_id)
            if not self._is_online(client_id):
                raise CoordinatorError("This machine is offline")
            if self._model is None:
                raise CoordinatorError("Train a model first, so there is something to detect with")
            client.pending_attack = attack

    def clients(self) -> list[dict]:
        with self._lock:
            result = []
            for row in self._db.clients():
                online = self._is_online(row["id"])
                risk = self._clients[row["id"]].risk if online else None
                suspicious = risk is not None and risk >= self._settings.alert_threshold
                result.append(row | {"online": online, "risk": risk, "suspicious": suspicious})
            return result

    def progress(self) -> dict | None:
        """The round being collected now, if training is running."""
        with self._lock:
            self._check_deadline()
            run = self._run
            return {"round": run.round, "responded": sorted(run.responded),
                    "participants": sorted(run.participants)} if run else None

    # Internal: callers hold the lock
    def _client(self, client_id: str) -> ClientState:
        if client_id not in self._clients:
            raise UnknownClient(f"{client_id} is not registered")
        return self._clients[client_id]

    def _is_online(self, client_id: str) -> bool:
        client = self._clients.get(client_id)
        return bool(client) and (
            self._clock() - client.last_seen <= self._settings.client_offline_seconds)

    def _set_deadline(self) -> None:
        self._run.deadline = self._clock() + self._settings.round_timeout_seconds

    def _check_deadline(self) -> None:
        """Don't let one client that went offline block everyone else."""
        if self._run and self._clock() > self._run.deadline:
            self._close_round()

    def _close_round(self) -> None:
        run = self._run
        needed = self._settings.min_clients
        if len(run.accepted) < needed:
            self._db.finish_run(run.id, "failed", f"Round {run.round} got {len(run.accepted)} "
                                                  f"usable updates and needs {needed}")
            self._run = None
            return
        for kind in KINDS:
            self._combine(run, kind)
        metrics = {kind: evaluate(RansomwareModel(run.weights[kind], kind=kind), *self._test[kind])
                   for kind in KINDS}
        self._db.save_round(run.id, run.round, metrics, _bundle_json(run.weights))
        if run.round == run.total_rounds:
            self._db.finish_run(run.id, "completed")
            self._model = (f"{run.id}.{run.round}", _bundle_json(run.weights))
            self._run = None
            return
        run.round += 1
        run.responded, run.accepted = set(), {}
        self._set_deadline()

    def _combine(self, run: Run, kind: str) -> None:
        """Move one model forward, unless that would make it clearly worse."""
        def score(weights: Weights) -> float:
            return balanced_score(evaluate(RansomwareModel(weights, kind=kind), *self._check[kind]))

        limit = self._settings.max_score_drop
        combined, left_out = checked_average(
            {client: (update[kind], counts[kind]) for client, (update, counts) in run.accepted.items()},
            score, limit, self._settings.min_clients)
        for client in left_out:
            self._db.reject_update(run.id, run.round, client,
                                   f"made the {MODEL_NAMES[kind]} clearly worse on the server's check")
        if combined is None:
            return  # keep the model from the round before
        result = score(combined)
        if result >= run.best.get(kind, 0) - limit:
            run.weights[kind] = combined
            run.best[kind] = max(result, run.best.get(kind, 0))


def _bundle_json(weights: Bundle) -> dict:
    return {kind: to_json(value) for kind, value in weights.items()}
