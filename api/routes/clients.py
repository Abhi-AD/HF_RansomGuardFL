"""Client status and simulated attacks, for the dashboard."""
from typing import Literal

from fastapi import APIRouter
from pydantic import BaseModel

from api.dependencies import ClientId, CoordinatorDep
from simulator.ransomware_like import ATTACKS

router = APIRouter(prefix="/api/clients", tags=["clients"])


class Simulation(BaseModel):
    attack: Literal[ATTACKS]


@router.get("")
def list_clients(coordinator: CoordinatorDep) -> list[dict]:
    return coordinator.clients()


@router.post("/{client_id}/simulate", status_code=202)
def simulate_attack(client_id: ClientId, body: Simulation, coordinator: CoordinatorDep) -> dict:
    coordinator.simulate(client_id, body.attack)
    return {"queued": body.attack}
