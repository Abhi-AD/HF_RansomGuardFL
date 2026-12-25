"""FastAPI application entry point.

    python -m api.main
"""
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

import uvicorn
from fastapi import FastAPI, Request
from fastapi.middleware.trustedhost import TrustedHostMiddleware
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles

from api.db import Database
from api.routes import alerts, clients, federated, rounds
from client.features import load_dataset
from coordinator.server import Coordinator, CoordinatorError, UnknownClient
from shared.config import ROOT, Settings, get_settings

DASHBOARD = ROOT / "dashboard" / "dist"


def create_app(settings: Settings) -> FastAPI:
    @asynccontextmanager
    async def lifespan(app: FastAPI) -> AsyncIterator[None]:
        database = Database(settings.database_file)
        database.initialize()
        test_data = load_dataset(settings.data_root / "test" / "events.csv")
        app.state.settings = settings
        app.state.database = database
        app.state.coordinator = Coordinator(database, test_data, settings)
        yield

    app = FastAPI(title="RansomGuard FL", lifespan=lifespan)
    # Stops other websites from reaching this server through a rebound domain name.
    app.add_middleware(TrustedHostMiddleware,
                       allowed_hosts=["localhost", "127.0.0.1", "testserver", settings.host])

    @app.exception_handler(CoordinatorError)
    def coordinator_error(_: Request, error: CoordinatorError) -> JSONResponse:
        status = 404 if isinstance(error, UnknownClient) else 409
        return JSONResponse({"detail": str(error)}, status)

    for module in (federated, clients, rounds, alerts):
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
