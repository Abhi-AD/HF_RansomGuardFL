"""Alerts and their review status, for the dashboard."""
from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel

router = APIRouter(prefix="/api/alerts", tags=["alerts"])


class Review(BaseModel):
    reviewed: bool = True


@router.get("")
def list_alerts(request: Request) -> list[dict]:
    return request.app.state.database.alerts()


@router.patch("/{alert_id}", status_code=204)
def review_alert(alert_id: int, body: Review, request: Request) -> None:
    if not request.app.state.database.review_alert(alert_id):
        raise HTTPException(404, "No alert has that id")
