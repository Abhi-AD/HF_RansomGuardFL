"""The prepared training data, for the dashboard: features.csv and target.csv.

`ML/src/02_preprocessing.ipynb` writes both files. Row n of one belongs to row n
of the other. They are read once, on the first request.
"""
import csv
from collections import Counter
from functools import cached_property
from pathlib import Path
from threading import Lock
from typing import Annotated

import numpy as np
from fastapi import APIRouter, HTTPException, Query, Request

from shared.filefeatures import BEHAVIOUR, FLAGS, NUMERIC

router = APIRouter(prefix="/api/dataset", tags=["dataset"])

PAGE_SIZE = 10
TOP_VALUES = 4
PERCENTILES = (10, 25, 50, 75, 90)
MODEL_USES = {*NUMERIC, *(column for column, _ in FLAGS)}


def _read(path: Path) -> tuple[list[str], list[list[str]]]:
    with path.open(newline="", encoding="utf-8") as file:
        reader = csv.reader(file)
        header = next(reader, [])
        known: dict[str, str] = {}  # most values repeat, so each is kept in memory once
        return header, [[known.setdefault(value, value) for value in row] for row in reader]


def _numbers(values: list[str]) -> np.ndarray | None:
    try:
        return np.array([float(value or "nan") for value in values])
    except ValueError:
        return None


class TrainingData:
    def __init__(self, folder: Path):
        self.features, self.rows = _read(folder / "features.csv")
        _, target = _read(folder / "target.csv")
        if len(target) != len(self.rows):
            raise ValueError("features.csv and target.csv have different numbers of rows")
        self.target = [row[0] for row in target]
        self.targets = Counter(self.target).most_common()
        self._members = {name: [i for i, t in enumerate(self.target) if t == name]
                         for name, _ in self.targets}

    @cached_property
    def summary(self) -> dict:
        return {
            "rows": len(self.rows),
            "targets": [{"name": name, "count": count} for name, count in self.targets],
            "features": [{"name": name, "label": BEHAVIOUR.get(name),
                          "numeric": _numbers(self._column(name)) is not None,
                          "used": name in MODEL_USES} for name in self.features],
        }

    def _column(self, feature: str) -> list[str]:
        index = self.features.index(feature)
        return [row[index] for row in self.rows]

    def feature(self, name: str) -> dict:
        """How one feature's values differ between the targets."""
        column = self._column(name)
        numbers = _numbers(column)
        if numbers is not None:
            groups = []
            for target, members in self._members.items():
                known = numbers[members][~np.isnan(numbers[members])]
                points = np.percentile(known, PERCENTILES).tolist() if len(known) else None
                groups.append({"target": target, "percentiles": points})
            return {"name": name, "numeric": True, "groups": groups}
        top = [value for value, _ in Counter(column).most_common(TOP_VALUES)]
        groups = []
        for target, members in self._members.items():
            counts = Counter(column[i] for i in members)
            groups.append({"target": target, "shares": [counts[v] / len(members) for v in top]})
        return {"name": name, "numeric": False, "values": top, "groups": groups}

    @cached_property
    def _text(self) -> list[str]:
        """Each record as one lower-case line, to search in."""
        return ["\n".join((target, *row)).lower() for target, row in zip(self.target, self.rows)]

    def page(self, target: str | None, page: int, search: str = "") -> dict:
        members = self._members[target] if target else range(len(self.rows))
        if wanted := search.strip().lower():
            members = [i for i in members if wanted in self._text[i]]
        shown = members[(page - 1) * PAGE_SIZE : page * PAGE_SIZE]
        return {"total": len(members), "size": PAGE_SIZE,
                "rows": [{"number": i + 1, "target": self.target[i], "values": self.rows[i]}
                         for i in shown]}


_loaded: dict[Path, TrainingData] = {}
_loading = Lock()


def _data(request: Request) -> TrainingData:
    folder = request.app.state.settings.results_folder
    with _loading:
        if folder not in _loaded:
            try:
                _loaded[folder] = TrainingData(folder)
            except FileNotFoundError as error:
                raise HTTPException(404, f"{Path(error.filename).name} is missing from {folder.name}")
            except ValueError as error:
                raise HTTPException(500, str(error))
        return _loaded[folder]


@router.get("")
def summary(request: Request) -> dict:
    return _data(request).summary


@router.get("/features/{name}")
def feature(name: str, request: Request) -> dict:
    data = _data(request)
    if name not in data.features:
        raise HTTPException(404, "No feature has that name")
    return data.feature(name)


@router.get("/rows")
def rows(request: Request, target: str | None = None,
         page: Annotated[int, Query(ge=1)] = 1,
         search: Annotated[str, Query(max_length=100)] = "") -> dict:
    data = _data(request)
    if target is not None and target not in dict(data.targets):
        raise HTTPException(404, "No target has that name")
    return data.page(target, page, search)
