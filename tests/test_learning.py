from random import Random

import numpy as np
import pytest

from client.detect import Detector
from client.features import extract
from coordinator.strategy import (RejectedUpdate, capped_counts, checked_average,
                                  federated_average, validate_update)
from shared.dataset import FAMILIES, _split, client_files, held_out_rows
from shared.filefeatures import INPUTS, NUMERIC
from shared.model import RansomwareModel, to_json
from shared.schema import FEATURES
from simulator.events import Event
from simulator.generate import client_windows
from simulator.ransomware_like import attack_window


def test_average_counts_clients_by_number_of_examples():
    average = federated_average([([np.array([0.0])], 1), ([np.array([4.0])], 3)])
    assert average[0][0] == 3.0


def test_features_summarize_a_window():
    values = dict(zip(FEATURES, extract([
        Event("write", "C:/a/1.docx", "x.exe", "y.exe", 4.0, 7.9),
        Event("write", "C:/b/2.docx", "x.exe", "y.exe", 5.0, 5.0),
        Event("rename", "C:/b/2.docx", "x.exe", "y.exe", 5.0, 5.0),
        Event("process_start", "", "powershell.exe", "winword.exe", 0, 0),
    ])))
    assert values["files_written"] == 2 and values["files_renamed"] == 1
    assert values["folders_touched"] == 2
    assert values["entropy_increase"] == pytest.approx(1.95)
    assert values["high_entropy_share"] == 0.5
    assert values["suspicious_process_starts"] == 1


def test_an_empty_window_has_no_activity():
    assert extract([]) == [0.0] * len(FEATURES)


def test_weights_survive_a_round_trip():
    model = RansomwareModel(seed=3)
    x = np.random.default_rng(0).random((5, len(FEATURES)))
    copy = RansomwareModel(validate_update(to_json(model.get_weights()), model.get_weights(), 1))
    assert np.allclose(model.risk(x), copy.risk(x))


@pytest.mark.parametrize("change", ["nan", "shape", "missing", "text", "huge"])
def test_unsafe_updates_are_rejected(change):
    current = RansomwareModel().get_weights()
    update = to_json(current)
    if change == "nan":
        update[3] = [float("nan")]
    elif change == "shape":
        update[3] = [0.0, 0.0]
    elif change == "missing":
        update.pop()
    elif change == "text":
        update[3] = ["x"]
    else:
        update[3] = [1000.0]
    with pytest.raises(RejectedUpdate):
        validate_update(update, current, max_norm=25)


def test_each_client_always_gets_the_same_data():
    first, second = client_windows("client_1"), client_windows("client_1")
    assert first == second and first != client_windows("client_2")


def test_detector_waits_for_two_windows_and_alerts_once():
    detector = Detector(np.zeros((1, len(FEATURES))), threshold=0.0001)
    detector.update_model(RansomwareModel().get_weights())
    raw = extract(attack_window("in_place", "office", Random(1)))
    alerts = [detector.score(raw)[1] for _ in range(4)]
    assert [bool(a) for a in alerts] == [False, True, False, False]


def test_the_file_scanner_never_sees_sandbox_verdicts():
    assert not any(word in name for name in NUMERIC
                   for word in ("malicious", "suspicious", "monitored", "unknown", "threats"))


def test_test_files_are_never_used_for_training(settings):
    path = settings.dataset_file
    held_out = {row["md5"] for row in held_out_rows(path)}
    train, check, _ = _split(path)
    assert held_out and held_out.isdisjoint(row["md5"] for row in train + check)
    assert check and {r["md5"] for r in check}.isdisjoint(r["md5"] for r in train)


def test_each_machine_learns_one_kind_of_attack(settings):
    for client_id in FAMILIES:
        x, y = client_files(settings.dataset_file, client_id)
        assert x.shape[1] == INPUTS and 0 < y.mean() < 1


def test_a_client_cannot_claim_more_weight_than_the_others():
    assert capped_counts({"a": 3000, "b": 4000, "liar": 1_000_000}) == {"a": 3000, "b": 4000, "liar": 4000}


def test_an_update_that_spoils_the_result_is_left_out():
    honest, poisoned = [np.array([1.0])], [np.array([-9.0])]
    score = lambda weights: float(weights[0][0] > 0)  # good while the value stays positive
    updates = {"a": (honest, 10), "b": (honest, 10), "bad": (poisoned, 10)}
    combined, left_out = checked_average(updates, score, max_drop=0.1, min_clients=2)
    assert left_out == ["bad"] and combined[0][0] == 1.0
    combined, left_out = checked_average(updates, score, max_drop=0.1, min_clients=3)
    assert combined is None and left_out == ["bad"]
