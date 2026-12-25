"""FastAPI application entry point.

    python -m api.main
"""
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

import numpy as np
import uvicorn
from fastapi import FastAPI, Request
from fastapi.middleware.trustedhost import TrustedHostMiddleware
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles

from api.db import Database
from api.routes import alerts, clients, dataset, federated, files, research, rounds
from client.features import extract, load_dataset
from coordinator.server import Coordinator, CoordinatorError, UnknownClient
from shared.config import ROOT, Settings, get_settings
from shared.ml1 import MODEL_FILE, ResearchModel
from shared.dataset import check_files, held_out_files, held_out_rows
from shared.schema import scale
from simulator.generate import check_windows

DASHBOARD = ROOT / "dashboard" / "dist"


def create_app(settings: Settings) -> FastAPI:
    @asynccontextmanager
    async def lifespan(app: FastAPI) -> AsyncIterator[None]:
        database = Database(settings.database_file)
        database.initialize()
        test_data = {
            "activity": load_dataset(settings.data_root / "test" / "events.csv"),
            "files": held_out_files(settings.dataset_file),
        }
        windows = check_windows()
        check_data = {
            "activity": (scale(np.array([extract(events) for _, events in windows])),
                         np.array([label for label, _ in windows])),
            "files": check_files(settings.dataset_file),
        }
        saved = settings.results_folder / MODEL_FILE
        app.state.scanner = files.Scanner(held_out_rows(settings.dataset_file),
                                          ResearchModel(settings.results_folder) if saved.is_file() else None)
        app.state.settings = settings
        app.state.database = database
        app.state.coordinator = Coordinator(database, test_data, check_data, settings)
        yield

    app = FastAPI(title="RansomGuard FL", lifespan=lifespan)
    # Stops other websites from reaching this server through a rebound domain name.
    app.add_middleware(TrustedHostMiddleware,
                       allowed_hosts=["localhost", "127.0.0.1", "testserver", settings.host])

    @app.exception_handler(CoordinatorError)
    def coordinator_error(_: Request, error: CoordinatorError) -> JSONResponse:
        status = 404 if isinstance(error, UnknownClient) else 409
        return JSONResponse({"detail": str(error)}, status)

    for module in (federated, clients, rounds, alerts, files, dataset, research):
        app.include_router(module.router)
    if DASHBOARD.is_dir():
        app.mount("/", StaticFiles(directory=DASHBOARD, html=True), name="dashboard")
    return app


if __name__ == "__main__":
    config = get_settings()
    try:
        uvicorn.run(create_app(config), host=config.host, port=config.port, log_level="warning")
    except KeyboardInterrupt:
        pass
