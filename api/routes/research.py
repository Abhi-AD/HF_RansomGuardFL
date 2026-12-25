"""The results of the research notebooks, for the dashboard.

`ML/src/06_export_dashboard.py` writes the file served here.
"""
import json

from fastapi import APIRouter, HTTPException, Request

from shared.ml1 import REPORT_FILE

router = APIRouter(prefix="/api/research", tags=["research"])


@router.get("")
def report(request: Request) -> dict:
    path = request.app.state.settings.results_folder / REPORT_FILE
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except FileNotFoundError:
        raise HTTPException(404, "No research results. Run python ML/src/06_export_dashboard.py")
