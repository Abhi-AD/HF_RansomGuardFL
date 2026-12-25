"""Alerts, their review status and their totals, for the dashboard."""
from collections import Counter
from datetime import datetime, timedelta, timezone
from typing import Literal

from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel

router = APIRouter(prefix="/api/alerts", tags=["alerts"])

# period -> (number of time buckets, seconds in each)
PERIODS = {"15m": (15, 60), "1h": (12, 300), "24h": (24, 3600)}
ISO = "%Y-%m-%dT%H:%M:%SZ"  # how the database stores times


class Review(BaseModel):
    reviewed: bool = True


@router.get("")
def list_alerts(request: Request) -> list[dict]:
    return request.app.state.database.alerts(100)


@router.get("/summary")
def summarise(request: Request, period: Literal["15m", "1h", "24h"] = "15m") -> dict:
    count, seconds = PERIODS[period]
    now = int(datetime.now(timezone.utc).timestamp())
    first = (now // seconds - count + 1) * seconds  # the last bucket is the current one
    database = request.app.state.database
    alerts = database.alerts_since(datetime.fromtimestamp(first, timezone.utc).strftime(ISO))

    buckets = [Counter() for _ in range(count)]
    for alert in alerts:
        when = datetime.strptime(alert["created_at"], ISO).replace(tzinfo=timezone.utc)
        index = (int(when.timestamp()) - first) // seconds
        buckets[min(index, count - 1)][alert["client_id"]] += 1
    signs = Counter(reason["feature"] for alert in alerts for reason in alert["reasons"])
    start = datetime.fromtimestamp(first, timezone.utc)
    return {
        "total": len(alerts),
        "false_alarms": sum(not alert["simulated"] for alert in alerts),
        "open": database.open_alerts(),  # all of them, however old
        "by_client": Counter(alert["client_id"] for alert in alerts),
        "signs": [{"feature": name, "count": n} for name, n in signs.most_common()],
        "buckets": [{"start": (start + timedelta(seconds=i * seconds)).strftime(ISO), "counts": counts}
                    for i, counts in enumerate(buckets)],
    }


@router.patch("/{alert_id}", status_code=204)
def review_alert(alert_id: int, body: Review, request: Request) -> None:
    if not request.app.state.database.review_alert(alert_id):
        raise HTTPException(404, "No alert has that id")
