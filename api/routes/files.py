"""Scans a file the model has never seen, for the dashboard.

The files are rows of the held-out test set: recorded facts about a program,
not the program itself, so nothing is ever run.
"""
from random import Random
from typing import Literal

import numpy as np
from fastapi import APIRouter, Request
from pydantic import BaseModel

from api.dependencies import CoordinatorDep
from shared.filefeatures import BEHAVIOUR, NUMERIC, encode, values
from shared.model import RansomwareModel, from_json

router = APIRouter(prefix="/api/files", tags=["files"])

DANGEROUS_FROM = 0.5  # the same line the accuracy figures use


class Scanner:
    def __init__(self, rows: list[dict]):
        self._pools = {
            "ransomware": [r for r in rows if r["Category"] == "Ransomware"],
            "safe": [r for r in rows if r["Category"] == "Benign"],
            "other": [r for r in rows if r["Category"] not in ("Ransomware", "Benign")],
        }
        self._typical = np.median([values(r) for r in self._pools["safe"]], axis=0)
        self._random = Random()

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
            "reasons": self._reasons(model, raw, risk) if dangerous else [],
        }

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


@router.post("/check")
def check_file(body: Check, request: Request, coordinator: CoordinatorDep) -> dict:
    _, weights = coordinator.model()  # 409 until a model has been trained
    return request.app.state.scanner.check(body.kind, from_json(weights["files"], "files"))
