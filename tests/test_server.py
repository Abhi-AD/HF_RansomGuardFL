import json

import pytest

from api.db import Database
from client.fl_client import FederatedClient
from shared.config import ROOT
from shared.ml1 import ResearchModel, read_table
from shared.model import KINDS, RansomwareModel, to_json
from simulator.generate import CLIENTS

ZERO = {kind: {"precision": 0, "recall": 0, "f1": 0, "false_positive_rate": 0} for kind in KINDS}
ONE_EACH = {kind: 1 for kind in KINDS}


def fresh_weights():
    return {kind: to_json(RansomwareModel(kind=kind).get_weights()) for kind in KINDS}


@pytest.fixture
def clients(settings, signed_in):
    clients = [FederatedClient(client_id, settings, signed_in) for client_id in CLIENTS]
    for client in clients:
        client.register()
    return clients


def test_full_run_trains_detects_and_saves(server, settings, clients):
    assert server.post("/api/runs", json={"rounds": 8, "epochs": 5}).status_code == 201
    for _ in range(9):
        for client in clients:
            client.step()

    latest = server.get("/api/runs/latest").json()
    assert latest["run"]["status"] == "completed" and latest["progress"] is None
    assert [r["number"] for r in latest["run"]["rounds"]] == list(range(1, 9))
    assert set(latest["run"]["rounds"][-1]["alone"]) == set(CLIENTS)
    assert latest["run"]["rounds"][-1]["federated"]["activity"]["f1"] > 0.7
    assert latest["run"]["rounds"][-1]["federated"]["files"]["f1"] > 0.6

    assert server.post("/api/clients/client_1/simulate", json={"attack": "rename_burst"}).status_code == 202
    for _ in range(8):
        clients[0].step()
    alert = next(a for a in server.get("/api/alerts").json() if a["simulated"])
    assert alert["client_id"] == "client_1" and alert["reasons"] and not alert["reviewed"]
    assert server.patch(f"/api/alerts/{alert['id']}", json={}).status_code == 204
    assert all(a["reviewed"] for a in server.get("/api/alerts").json() if a["id"] == alert["id"])

    # Everything is still there after a restart.
    reopened = Database(settings.database_file)
    reopened.initialize()
    assert reopened.latest_run()["status"] == "completed"
    assert reopened.latest_model()[0] == "1.8"


def test_only_weights_and_metrics_leave_the_client(server, clients, signed_in, monkeypatch):
    sent = []
    original = signed_in.post
    monkeypatch.setattr(signed_in, "post", lambda path, json: sent.append(json) or original(path, json=json))
    server.post("/api/runs", json={"rounds": 1, "epochs": 1})
    clients[0].step()
    update = next(body for body in sent if "weights" in body)
    assert set(update) == {"client_id", "run_id", "round", "examples", "weights", "baseline"}
    assert not any(text in json.dumps(sent) for text in ("C:/", ".docx", ".exe"))


def test_clients_need_the_token(server):
    body = {"client_id": "client_1", "profile": "office", "raw_bytes": 1, "windows": 1}
    assert server.post("/api/federated/register", json=body).status_code == 401
    wrong = {"Authorization": "Bearer wrong"}
    assert server.post("/api/federated/register", json=body, headers=wrong).status_code == 401


def test_requests_under_another_host_name_are_refused(server):
    assert server.get("/api/clients", headers={"Host": "evil.example"}).status_code == 400


def test_training_needs_enough_machines(server):
    response = server.post("/api/runs", json={})
    assert response.status_code == 409 and "at least 2" in response.json()["detail"]


def test_simulation_needs_a_model(server, clients):
    assert server.post("/api/clients/client_1/simulate", json={"attack": "in_place"}).status_code == 409


def test_repeated_and_unrequested_updates_are_refused(server, clients, signed_in):
    server.post("/api/runs", json={"rounds": 2, "epochs": 1})
    clients[0].step()
    body = {"client_id": "client_1", "run_id": 1, "round": 1, "examples": ONE_EACH,
            "weights": fresh_weights(), "baseline": ZERO}
    assert signed_in.post("updates", json=body).status_code == 409
    assert signed_in.post("updates", json=body | {"round": 9}).status_code == 409


def test_a_poisoned_update_is_left_out(server, clients, signed_in):
    server.post("/api/runs", json={"rounds": 1, "epochs": 1})
    weights = fresh_weights()
    weights["files"][3] = [1e6]
    body = {"client_id": "client_1", "run_id": 1, "round": 1, "examples": ONE_EACH,
            "weights": weights, "baseline": ZERO}
    assert signed_in.post("updates", json=body).json()["accepted"] is False
    clients[1].step()
    clients[2].step()
    run = server.get("/api/runs/latest").json()["run"]
    assert run["status"] == "completed" and "client_1" in run["rounds"][0]["rejected"]


def test_an_offline_client_does_not_block_training(server, clients):
    coordinator = server.app.state.coordinator
    server.post("/api/runs", json={"rounds": 1, "epochs": 1})
    clients[0].step()
    clients[1].step()
    late = coordinator._clock() + 1000
    coordinator._clock = lambda: late
    assert server.get("/api/runs/latest").json()["run"]["status"] == "completed"


def test_a_run_cut_off_by_a_restart_is_marked_failed(settings):
    database = Database(settings.database_file)
    database.initialize()
    database.create_run(5, 1)
    database.initialize()
    assert database.latest_run()["status"] == "failed"


def test_checking_a_file_needs_a_model(server):
    assert server.post("/api/files/check", json={"kind": "safe"}).status_code == 409


def test_a_trained_model_judges_unseen_files(server, clients):
    server.post("/api/runs", json={"rounds": 8, "epochs": 1})
    for _ in range(9):
        for client in clients:
            client.step()
    for kind in ("ransomware", "safe", "other"):
        result = server.post("/api/files/check", json={"kind": kind}).json()
        assert 0 <= result["risk"] <= 1 and result["name"].endswith(".exe")
        assert result["correct"] == (result["dangerous"] == (kind != "safe"))
    assert server.post("/api/files/check", json={"kind": "virus"}).status_code == 422


def test_an_old_database_is_kept_as_a_backup(settings):
    import sqlite3
    with sqlite3.connect(settings.database_file) as db:
        db.execute("PRAGMA user_version = 1")
    db.close()
    Database(settings.database_file).initialize()
    assert settings.database_file.with_name("test.db.v1.bak").is_file()


def test_training_data_shows_features_with_their_targets(server, settings):
    folder = settings.results_folder
    assert server.get("/api/dataset").status_code == 404  # nothing prepared yet
    folder.mkdir()
    (folder / "features.csv").write_text("apis,PEType\n1,PE32\n3,PE32\n10,PE32+\n", encoding="utf-8")
    (folder / "target.csv").write_text("Category\nBenign\nBenign\nRansomware\n", encoding="utf-8")

    summary = server.get("/api/dataset").json()
    assert summary["rows"] == 3
    assert summary["targets"] == [{"name": "Benign", "count": 2}, {"name": "Ransomware", "count": 1}]
    assert [(f["name"], f["numeric"]) for f in summary["features"]] == [("apis", True), ("PEType", False)]

    numeric = server.get("/api/dataset/features/apis").json()
    assert [g["percentiles"][2] for g in numeric["groups"]] == [2, 10]
    text = server.get("/api/dataset/features/PEType").json()
    assert text["values"] == ["PE32", "PE32+"] and text["groups"][1]["shares"] == [0, 1]
    assert server.get("/api/dataset/features/nothing").status_code == 404

    page = server.get("/api/dataset/rows", params={"target": "Ransomware"}).json()
    assert page["total"] == 1
    assert page["rows"] == [{"number": 3, "target": "Ransomware", "values": ["10", "PE32+"]}]
    assert server.get("/api/dataset/rows", params={"page": 9}).json()["rows"] == []
    found = server.get("/api/dataset/rows", params={"search": "pe32+"}).json()
    assert found["total"] == 1 and found["rows"][0]["number"] == 3
    assert server.get("/api/dataset/rows", params={"search": "pe32+", "target": "Benign"}).json()["total"] == 0
    assert server.get("/api/dataset/rows", params={"target": "nothing"}).status_code == 404


def test_alert_summary_counts_by_computer_and_sign(server, clients, signed_in):
    empty = server.get("/api/alerts/summary").json()
    assert empty["total"] == 0 and empty["open"] == 0 and len(empty["buckets"]) == 15
    for simulated in (True, False):
        signed_in.post("alerts", json={"client_id": "client_2", "risk": 0.9, "simulated": simulated,
                                       "reasons": [{"feature": "files_renamed", "value": 40}]})
    summary = server.get("/api/alerts/summary", params={"period": "1h"}).json()
    assert summary["total"] == 2 and summary["open"] == 2 and summary["false_alarms"] == 1
    assert summary["by_client"] == {"client_2": 2}
    assert summary["signs"] == [{"feature": "files_renamed", "count": 2}]
    assert sum(bucket["counts"].get("client_2", 0) for bucket in summary["buckets"]) == 2
    assert server.get("/api/alerts/summary", params={"period": "1y"}).status_code == 422


@pytest.mark.parametrize("shift", [-50.0, -9.0])
def test_a_poisoned_update_does_not_get_into_the_model(server, clients, signed_in, monkeypatch, shift):
    """A dishonest client pushes the file scanner towards calling every file safe."""
    honest_post = signed_in.post

    def poison(path, json):
        if path == "updates" and json["client_id"] == "client_2":
            json["weights"]["files"][3][0] += shift
            json["examples"]["files"] = 1_000_000
        return honest_post(path, json=json)

    monkeypatch.setattr(signed_in, "post", poison)
    server.post("/api/runs", json={"rounds": 6, "epochs": 3})
    for _ in range(7):
        for client in clients:
            client.step()

    run = server.get("/api/runs/latest").json()["run"]
    assert run["status"] == "completed"
    assert all("client_2" in r["rejected"] for r in run["rounds"])
    assert run["rounds"][-1]["federated"]["files"]["recall"] > 0.5


def test_an_uploaded_sample_gets_a_report(server, clients):
    sample = server.get("/api/files/sample/ransomware")
    assert "attachment" in sample.headers["content-disposition"]
    header = sample.text.splitlines()[0]
    assert "Category" not in header and "malicious" not in header  # no answers inside
    assert server.post("/api/files/report", json={"csv": sample.text}).status_code == 409

    server.post("/api/runs", json={"rounds": 3, "epochs": 1})
    for _ in range(4):
        for client in clients:
            client.step()
    report = server.post("/api/files/report", json={"csv": sample.text}).json()
    assert report["actual"] == "Ransomware" and 0 <= report["risk"] <= 1
    assert len(report["behaviour"]) == 11

    for bad in ("", "hello", "md5,sha1\nabc,def\n"):
        assert server.post("/api/files/report", json={"csv": bad}).status_code == 422
    twice = sample.text + sample.text.splitlines()[1] + "\n"  # a dataset, not a report
    refused = server.post("/api/files/report", json={"csv": twice})
    assert refused.status_code == 422 and "more than one record" in refused.json()["detail"]


def test_the_research_results_and_second_opinion(server):
    report = server.get("/api/research")
    assert report.status_code == 404  # this test's results folder is empty
    saved = ROOT / "ML" / "results"
    model = ResearchModel(saved)
    header, rows = read_table(saved / "features.csv")
    _, target = read_table(saved / "target.csv")
    verdicts = [model.judge(dict(zip(header, row)))["dangerous"] == (kind[0] != "Benign")
                for row, kind in zip(rows[::50], target[::50])]
    assert sum(verdicts) / len(verdicts) > 0.95
