"""Training runs and their metrics, for the dashboard."""
from fastapi import APIRouter, Request
from pydantic import BaseModel, Field

from api.dependencies import CoordinatorDep

router = APIRouter(prefix="/api/runs", tags=["training"])


class NewRun(BaseModel):
    rounds: int = Field(default=15, ge=1, le=50)
    epochs: int = Field(default=3, ge=1, le=10)


@router.post("", status_code=201)
def start_run(body: NewRun, coordinator: CoordinatorDep) -> dict:
    return {"id": coordinator.start(body.rounds, body.epochs)}


@router.get("/latest")
def latest_run(request: Request, coordinator: CoordinatorDep) -> dict:
    progress = coordinator.progress()  # first, because it can close an overdue round
    return {"run": request.app.state.database.latest_run(), "progress": progress}
