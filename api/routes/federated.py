"""Endpoints that clients call. All of them need the client token."""
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, Field

from api.dependencies import CLIENT_ID_PATTERN, CoordinatorDep, require_client_token
from shared.model import KINDS
from shared.schema import FEATURES

MAX_BODY_BYTES = 3_000_000  # one update for both models is well under this


def limit_body(request: Request) -> None:
    length = request.headers.get("content-length", "")
    if request.method == "POST" and not (length.isdigit() and int(length) <= MAX_BODY_BYTES):
        raise HTTPException(413, "The request is too large or has no Content-Length")


router = APIRouter(prefix="/api/federated", tags=["federated"],
                   dependencies=[Depends(limit_body), Depends(require_client_token)])

ClientIdField = Annotated[str, Field(pattern=CLIENT_ID_PATTERN)]
Score = Annotated[float, Field(ge=0, le=1)]


class Registration(BaseModel):
    client_id: ClientIdField
    profile: Literal["office", "developer", "file_server"]
    raw_bytes: int = Field(ge=0)
    windows: int = Field(ge=1)
    files: int = Field(ge=1)


class Heartbeat(BaseModel):
    client_id: ClientIdField
    risk: Score | None = None


class Metrics(BaseModel):
    precision: Score
    recall: Score
    f1: Score
    false_positive_rate: Score
    ransomware_recall: Score | None = None


class Update(BaseModel):
    client_id: ClientIdField
    run_id: int
    round: int
    examples: dict[Literal[KINDS], Annotated[int, Field(ge=1, le=1_000_000)]] = Field(
        min_length=len(KINDS))
    weights: dict[Literal[KINDS], list] = Field(min_length=len(KINDS))
    baseline: dict[Literal[KINDS], Metrics] = Field(min_length=len(KINDS))


class Reason(BaseModel):
    feature: Literal[FEATURES]
    value: float = Field(ge=0, allow_inf_nan=False)


class NewAlert(BaseModel):
    client_id: ClientIdField
    risk: Score
    reasons: list[Reason] = Field(max_length=len(FEATURES))
    simulated: bool


@router.post("/register", status_code=204)
def register(body: Registration, coordinator: CoordinatorDep) -> None:
    coordinator.register(body.client_id, body.profile, body.raw_bytes, body.windows,
                         body.files)


@router.post("/heartbeat")
def heartbeat(body: Heartbeat, coordinator: CoordinatorDep) -> dict:
    return coordinator.heartbeat(body.client_id, body.risk)


@router.post("/updates")
def submit_update(body: Update, request: Request, coordinator: CoordinatorDep) -> dict:
    rejected = coordinator.submit(
        body.client_id, body.run_id, body.round, body.weights, body.examples,
        {kind: metrics.model_dump(exclude_none=True) for kind, metrics in body.baseline.items()},
        int(request.headers["content-length"]))
    return {"accepted": rejected is None, "reason": rejected}


@router.get("/model")
def get_model(coordinator: CoordinatorDep) -> dict:
    version, weights = coordinator.model()
    return {"version": version, "weights": weights}


@router.post("/alerts", status_code=204)
def raise_alert(body: NewAlert, coordinator: CoordinatorDep) -> None:
    coordinator.alert(body.client_id, body.risk,
                      [reason.model_dump() for reason in body.reasons], body.simulated)
