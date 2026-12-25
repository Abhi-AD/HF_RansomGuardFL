"""Shared request handling: the coordinator, client sign-in and id format."""
import secrets
from typing import Annotated

from fastapi import Depends, Header, HTTPException, Path, Request

from coordinator.server import Coordinator

CLIENT_ID_PATTERN = r"^[a-z0-9_-]{1,32}$"
ClientId = Annotated[str, Path(pattern=CLIENT_ID_PATTERN)]


def get_coordinator(request: Request) -> Coordinator:
    return request.app.state.coordinator


CoordinatorDep = Annotated[Coordinator, Depends(get_coordinator)]


def require_client_token(request: Request, authorization: Annotated[str, Header()] = "") -> None:
    expected = f"Bearer {request.app.state.settings.client_token}"
    # compare_digest takes the same time wherever the first difference is.
    if not secrets.compare_digest(authorization.encode(), expected.encode()):
        raise HTTPException(401, "Missing or wrong client token")
