"""Scans a file the model has never seen, for the dashboard.

The files are rows of the held-out test set: recorded facts about a program,
not the program itself, so nothing is ever run.
"""
import csv
import io
from random import Random
from typing import Literal

import numpy as np
from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel, Field

from api.dependencies import CoordinatorDep
from api.routes.federated import limit_body
from shared.filefeatures import BEHAVIOUR, FLAGS, NUMERIC, encode, values
from shared.ml1 import ResearchModel
from shared.model import RansomwareModel, from_json

router = APIRouter(prefix="/api/files", tags=["files"])

DANGEROUS_FROM = 0.5  # the same line the accuracy figures use

# What a sample report holds: what the model reads and what identifies the file,
# but not the sandbox's verdicts or the dataset's answer.
SAMPLE_COLUMNS = ("md5", "sha1", "file_extension", *dict.fromkeys((*NUMERIC, *(c for c, _ in FLAGS))))


class Scanner:
    def __init__(self, rows: list[dict], research: ResearchModel | None = None):
        self._research = research
        self._pools = {
            "ransomware": [r for r in rows if r["Category"] == "Ransomware"],
            "safe": [r for r in rows if r["Category"] == "Benign"],
            "other": [r for r in rows if r["Category"] not in ("Ransomware", "Benign")],
        }
        self._typical = np.median([values(r) for r in self._pools["safe"]], axis=0)
        self._random = Random()
        self._known = {r["md5"]: r for r in rows}  # test files only: never trained on

    def sample(self, kind: str) -> tuple[str, str]:
        """A file name and the text of one test file's report."""
        row = self._random.choice(self._pools[kind])
        output = io.StringIO()
        writer = csv.DictWriter(output, SAMPLE_COLUMNS, extrasaction="ignore")
        writer.writeheader()
        writer.writerow(row)
        return f"{kind}-sample-{row['md5'][:8]}.csv", output.getvalue()

    def report(self, row: dict, weights: list) -> dict:
        """Judge an uploaded report, and say what the dataset recorded about that file."""
        raw = values(row)
        model = RansomwareModel(weights, kind="files")
        risk = float(model.risk(encode(raw))[0])
        dangerous = risk >= DANGEROUS_FROM
        known = self._known.get(row["md5"])
        return {
            "md5": row["md5"][:64],
            "sha1": (row.get("sha1") or "")[:64],
            "type": " ".join(filter(None, (row.get("file_extension"), row["PEType"])))[:32],
            "dangerous": dangerous,
            "risk": risk,
            # None when the file is not one of the test files
            "actual": known and ("Safe program" if known["Category"] == "Benign" else known["Category"]),
            "second": self._second(known),
            "reasons": self._reasons(model, raw, risk) if dangerous else [],
            "behaviour": [{"label": label, "value": raw[NUMERIC.index(name)],
                           "typical": self._typical[NUMERIC.index(name)]}
                          for name, label in BEHAVIOUR.items()],
        }

    def check(self, kind: str, weights: list) -> dict:
        row = self._random.choice(self._pools[kind])
        raw = values(row)
        model = RansomwareModel(weights, kind="files")
        risk = float(model.risk(encode(raw))[0])
        dangerous = risk >= DANGEROUS_FROM
        return {
            "name": f"sample-{row['md5'][:8]}.exe",
            "dangerous": dangerous,
            "risk": risk,
            "actual": "Safe program" if row["Category"] == "Benign" else row["Category"],
            "correct": dangerous == (row["Category"] != "Benign"),
            "second": self._second(row),
            "reasons": self._reasons(model, raw, risk) if dangerous else [],
        }

    def _second(self, record: dict | None) -> dict | None:
        """The research model's view. It needs the dataset's full record of the file."""
        return self._research.judge(record) if self._research and record else None

    def _reasons(self, model: RansomwareModel, raw: np.ndarray, risk: float) -> list[dict]:
        """Recorded actions that raised the score most.

        Each is reset in turn to what a typical safe file does. Header fields are
        left out because their names mean nothing to most people.
        """
        columns = [NUMERIC.index(name) for name in BEHAVIOUR]
        variants = np.tile(raw, (len(columns), 1))
        for row, column in enumerate(columns):
            variants[row, column] = self._typical[column]
        drops = risk - model.risk(encode(variants))
        return [
            {"label": BEHAVIOUR[NUMERIC[columns[i]]], "value": raw[columns[i]],
             "typical": self._typical[columns[i]]}
            for i in np.argsort(-drops)[:3]
            if drops[i] > 0.01 and raw[columns[i]] > self._typical[columns[i]]
        ]


class Check(BaseModel):
    kind: Literal["ransomware", "safe", "other"]


def read_report(text: str) -> dict:
    """The first row of an uploaded CSV, checked for every column the model needs."""
    try:
        rows = csv.DictReader(io.StringIO(text.lstrip("\ufeff")))
        row, extra = next(rows, None), next(rows, None)
    except csv.Error:
        row = extra = None
    if extra is not None:
        raise HTTPException(422, "This file has more than one record. Upload a report about one program.")
    needed = ("md5", *NUMERIC, *(column for column, _ in FLAGS))
    if row is None or any(row.get(name) is None for name in needed):
        raise HTTPException(422, "This is not a file report. Download a sample to see the format.")
    return row


class Upload(BaseModel):
    csv: str = Field(max_length=100_000)


@router.get("/sample/{kind}")
def sample(kind: Literal["ransomware", "safe", "other"], request: Request) -> Response:
    name, text = request.app.state.scanner.sample(kind)
    return Response(text, media_type="text/csv",
                    headers={"Content-Disposition": f'attachment; filename="{name}"'})


@router.post("/report", dependencies=[Depends(limit_body)])
def report(body: Upload, request: Request, coordinator: CoordinatorDep) -> dict:
    row = read_report(body.csv)
    _, weights = coordinator.model()  # 409 until a model has been trained
    return request.app.state.scanner.report(row, from_json(weights["files"], "files"))


@router.post("/check")
def check_file(body: Check, request: Request, coordinator: CoordinatorDep) -> dict:
    _, weights = coordinator.model()  # 409 until a model has been trained
    return request.app.state.scanner.check(body.kind, from_json(weights["files"], "files"))
