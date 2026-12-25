"""Turns the results of notebooks 03 to 05 into the files the dashboard reads.

Run from the project folder after retraining:  python ML/src/06_export_dashboard.py

It reads the saved PyTorch model without PyTorch, rebuilds notebook 04's split
and preprocessing, and checks that it gets the accuracy the notebook reported
before writing anything.
"""
import collections
import csv
import io
import json
import pickle
import re
import sys
import zipfile
from pathlib import Path

import numpy as np
from sklearn.model_selection import train_test_split

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT))
from shared import ml1  # noqa: E402

RESULTS = ROOT / "ML" / "results"
CHECKPOINT = ROOT / "ML" / "models" / "ransomguard_federated.pth"
NOTEBOOK = ROOT / "ML" / "src" / "04_federated_learning.ipynb"
DATASET = ROOT / "ML" / "Dataset" / "ransom.csv"
SEED, CLIENTS = 42, 3
# Columns where the sandbox already says whether it thinks something is malicious.
VERDICTS = ("processes_malicious", "processes_suspicious", "files_malicious", "files_suspicious")


def read_weights(path: Path) -> list[np.ndarray]:
    """The layers in a PyTorch checkpoint. Only the types one holds may be loaded."""
    with zipfile.ZipFile(path) as archive:
        folder = next(n for n in archive.namelist() if n.endswith("/data.pkl")).rsplit("/", 1)[0]

        def tensor(storage, offset, size, stride, *_):
            count = int(np.prod(size))
            return storage[offset : offset + count].reshape(size).copy()

        class Reader(pickle.Unpickler):
            def find_class(self, module, name):
                allowed = {("collections", "OrderedDict"): collections.OrderedDict,
                           ("torch", "FloatStorage"): np.float32,
                           ("torch._utils", "_rebuild_tensor_v2"): tensor}
                if (module, name) not in allowed:
                    raise pickle.UnpicklingError(f"Unexpected type in the model file: {module}.{name}")
                return allowed[module, name]

            def persistent_load(self, saved_id):
                _, kind, key, _, _ = saved_id
                return np.frombuffer(archive.read(f"{folder}/data/{key}"), dtype="<f4")

        saved = Reader(io.BytesIO(archive.read(f"{folder}/data.pkl"))).load()
    if isinstance(saved, tuple):  # the notebook saved a one-item tuple
        saved = saved[0]
    return [np.array(value) for value in saved["model_state_dict"].values()]


def scores(actual: np.ndarray, risk: np.ndarray) -> dict:
    flagged = risk >= 0.5
    tp, fp = int((flagged & (actual == 1)).sum()), int((flagged & (actual == 0)).sum())
    fn, tn = int((~flagged & (actual == 1)).sum()), int((~flagged & (actual == 0)).sum())
    precision, recall = tp / max(tp + fp, 1), tp / max(tp + fn, 1)
    return {"files": len(actual), "accuracy": (tp + tn) / len(actual), "precision": precision,
            "recall": recall, "f1": 2 * precision * recall / max(precision + recall, 1e-9),
            "confusion": {"tn": tn, "fp": fp, "fn": fn, "tp": tp}}


def roc(actual: np.ndarray, risk: np.ndarray) -> tuple[list[list[float]], float]:
    order = np.argsort(-risk, kind="stable")
    last = np.r_[np.diff(risk[order]) != 0, True]  # one point for each distinct score
    hits = np.r_[0, np.cumsum(actual[order])[last] / actual.sum()]
    alarms = np.r_[0, np.cumsum(1 - actual[order])[last] / (1 - actual).sum()]
    area = float(np.sum(np.diff(alarms) * (hits[1:] + hits[:-1]) / 2))
    grid = np.unique(np.r_[np.linspace(0, 0.1, 51), np.linspace(0.1, 1, 46)])
    return [[float(x), float(np.interp(x, alarms, hits))] for x in grid], area


def rounds() -> list[dict]:
    """Each round's results, as the notebook printed them."""
    cells = json.loads(NOTEBOOK.read_text(encoding="utf-8"))["cells"]
    text = "".join("".join(o.get("text", "")) for c in cells for o in c.get("outputs", []))
    pattern = (r"Loss: ([\d.]+)\s+Accuracy: ([\d.]+)\s+Precision: ([\d.]+)\s+"
               r"Recall: ([\d.]+)\s+F1 Score: ([\d.]+)\s+ROC-AUC: ([\d.]+)")
    names = ("loss", "accuracy", "precision", "recall", "f1", "auc")
    return [{"round": i, **dict(zip(names, map(float, found)))}
            for i, found in enumerate(re.findall(pattern, text.split("ROUND 1", 1)[1]), 1)]


def main() -> None:
    header, rows = ml1.read_table(RESULTS / "features.csv")
    _, target = ml1.read_table(RESULTS / "target.csv")
    x = np.array([[ml1.number(value) for value in row] for row in rows])
    used = [i for i, name in enumerate(header) if not name.startswith("Unnamed:") and not np.isnan(x[:, i]).all()]
    x, features = x[:, used], [header[i] for i in used]
    kind = np.array([row[0].strip() for row in target])
    y = (kind != "Benign").astype(int)

    train, test = train_test_split(np.arange(len(y)), test_size=0.2, random_state=SEED, stratify=y)
    median = np.nanmedian(x[train], axis=0)
    filled = np.where(np.isnan(x), median, x)
    mean, scale = filled[train].mean(axis=0), filled[train].std(axis=0)
    scale[scale == 0] = 1
    weights = read_weights(CHECKPOINT)
    risk = ml1.forward((filled[test] - mean) / scale, weights)

    with (RESULTS / "federated_final_summary.csv").open(newline="", encoding="utf-8") as file:
        reported = next(csv.DictReader(file))
    measured = scores(y[test], risk)
    if abs(measured["accuracy"] - float(reported["Accuracy"])) > 0.002:
        raise SystemExit(f"Rebuilt accuracy {measured['accuracy']:.4f} does not match the notebook's "
                         f"{float(reported['Accuracy']):.4f}. Run notebook 04 again first.")

    # features.csv has no file hashes, but its rows are in the order of the dataset.
    with DATASET.open(newline="", encoding="utf-8") as file:
        records = list(csv.DictReader(file))
    if [r["Category"] for r in records] != kind.tolist():
        raise SystemExit("features.csv and the dataset are no longer in the same order.")
    md5 = np.array([r["md5"] for r in records])
    seen = set(md5[train].tolist())
    new = np.array([value not in seen for value in md5[test]])
    points, area = roc(y[test], risk)
    flagged = risk >= 0.5
    with (RESULTS / "model_comparison.csv").open(newline="", encoding="utf-8") as file:
        others = [{"name": row["Model"], "accuracy": float(row["Accuracy"]), "precision": float(row["Precision"]),
                   "recall": float(row["Recall"]), "f1": float(row["F1 Score"])} for row in csv.DictReader(file)]

    report = {
        "setup": {"clients": CLIENTS, "rounds": int(reported["Federated Rounds"]),
                  "local_epochs": int(reported["Local Epochs"]), "features": len(features),
                  "layers": [len(features), 128, 64, 1], "train_files": len(train), "test_files": len(test)},
        "federated": {**measured, "auc": area},
        "new_programs": {**scores(y[test][new], risk[new]), "auc": roc(y[test][new], risk[new])[1]},
        "repeated_test_files": int((~new).sum()),
        "verdict_features": [name for name in VERDICTS if name in features],
        "kinds": [{"name": str(name), "files": int((kind[test] == name).sum()),
                   "flagged": int((flagged & (kind[test] == name)).sum())}
                  for name in ("Ransomware", "RAT", "Stealer", "Trojan", "Benign")],
        "roc": points,
        "rounds": rounds(),
        "others": others,
    }
    np.savez_compressed(RESULTS / ml1.MODEL_FILE, features=np.array(features), median=median, mean=mean,
                        scale=scale, learned=np.array(sorted(seen)), **{f"weight_{i}": w for i, w in enumerate(weights)})
    (RESULTS / ml1.REPORT_FILE).write_text(json.dumps(report, indent=1), encoding="utf-8")
    print(f"Accuracy {measured['accuracy']:.4f} matches the notebook. On the {int(new.sum())} test files "
          f"whose program was not in training: {report['new_programs']['accuracy']:.4f}.")


if __name__ == "__main__":
    main()
