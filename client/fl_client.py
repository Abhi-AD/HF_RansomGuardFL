"""Exchanges model updates with the coordinator and watches local activity.

    python -m client.fl_client client_1

Only model weights, scores and alert summaries are sent. Raw events are not.
"""
import argparse
import logging
import time
from random import Random

import httpx

from client.detect import Detector
from client.features import extract, load_dataset
from client.train import LocalTrainer
from shared.config import Settings, get_settings
from shared.dataset import client_files, held_out_files
from shared.model import from_json, to_json
from simulator.benign import benign_window
from simulator.generate import CLIENTS
from simulator.ransomware_like import attack_window

HEARTBEAT_SECONDS = 1.5
ATTACK_WINDOWS = 5
log = logging.getLogger("client")


class FederatedClient:
    def __init__(self, client_id: str, settings: Settings, http: httpx.Client):
        self._id = client_id
        self._http = http
        self._profile = CLIENTS[client_id][0]
        path = settings.data_root / client_id / "events.csv"
        x, y = load_dataset(path)
        x_test, y_test = load_dataset(settings.data_root / "test" / "events.csv")
        files_x, files_y = client_files(settings.dataset_file, client_id)
        files_x_test, files_y_test, ransomware = held_out_files(settings.dataset_file)
        self._raw_bytes = path.stat().st_size
        self._examples = {"activity": len(y), "files": len(files_y)}
        self._trainers = {
            "activity": LocalTrainer(x, y, x_test, y_test),
            "files": LocalTrainer(files_x, files_y, files_x_test, files_y_test,
                                  kind="files", ransomware_test=ransomware),
        }
        self._detector = Detector(x[y == 0], settings.alert_threshold)
        self._model_version: str | None = None
        self._random = Random()
        self._attack: str | None = None
        self._attack_windows_left = 0

    def register(self) -> None:
        self._post("register", profile=self._profile, raw_bytes=self._raw_bytes,
                   windows=self._examples["activity"], files=self._examples["files"])
        log.info("%s registered", self._id)

    def step(self) -> bool:
        """Watch one window and do one task. Returns True if there may be more to do."""
        task = self._post("heartbeat", risk=self._watch()).json()
        if task["model_version"] not in (None, self._model_version):
            model = self._get("model").json()
            self._detector.update_model(from_json(model["weights"]["activity"]))
            self._model_version = model["version"]
        if task["action"] == "train":
            self._train(task)
            return True
        if task["action"] == "simulate":
            self._attack, self._attack_windows_left = task["attack"], ATTACK_WINDOWS
        return False

    def _watch(self) -> float | None:
        """Score one window of live activity.

        The activity is simulated. To watch a real machine, replace the
        next few lines with events from an operating-system monitor.
        """
        attacking = self._attack_windows_left > 0
        if attacking:
            self._attack_windows_left -= 1
            events = attack_window(self._attack, self._profile, self._random)
        else:
            events = benign_window(self._profile, self._random)
        risk, alert = self._detector.score(extract(events))
        if alert:
            self._post("alerts", risk=alert.risk, reasons=alert.reasons, simulated=attacking)
        return risk

    def _train(self, task: dict) -> None:
        weights, baseline = {}, {}
        for kind, trainer in self._trainers.items():
            # The file model overfits its own attack type if it trains longer.
            epochs = task["epochs"] if kind == "activity" else 1
            trained, baseline[kind] = trainer.train_round(
                task["run_id"], task["round"], from_json(task["weights"][kind], kind), epochs)
            weights[kind] = to_json(trained)
        result = self._post("updates", run_id=task["run_id"], round=task["round"],
                            examples=self._examples, weights=weights, baseline=baseline).json()
        if not result["accepted"]:
            log.warning("%s: update rejected: %s", self._id, result["reason"])

    def _post(self, path: str, **body) -> httpx.Response:
        return self._http.post(path, json={"client_id": self._id, **body}).raise_for_status()

    def _get(self, path: str) -> httpx.Response:
        return self._http.get(path).raise_for_status()


def run(client: FederatedClient) -> None:
    registered = False
    while True:
        busy = False
        try:
            if not registered:
                client.register()
                registered = True
            busy = client.step()
        except httpx.HTTPStatusError as error:
            status = error.response.status_code
            if status == 401:
                raise SystemExit("The coordinator rejected CLIENT_TOKEN. Check .env.") from error
            if status == 404:
                registered = False  # the server restarted and needs us to register again
            elif status != 409:  # 409: the round closed before our update arrived
                log.error("The coordinator returned %s: %s", status, error.response.text)
        except httpx.TransportError:
            registered = False
            log.info("Waiting for the coordinator")
        time.sleep(0.05 if busy else HEARTBEAT_SECONDS)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("client_id", choices=CLIENTS)
    args = parser.parse_args()
    logging.basicConfig(level=logging.INFO, format="%(message)s")
    logging.getLogger("httpx").setLevel(logging.WARNING)
    settings = get_settings()
    with httpx.Client(
        base_url=f"{settings.server_url}/api/federated/",
        headers={"Authorization": f"Bearer {settings.client_token}"},
        timeout=30,
        trust_env=False,  # a system proxy must not see local traffic
    ) as http:
        run(FederatedClient(args.client_id, settings, http))


if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        pass
