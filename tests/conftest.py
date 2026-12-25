import pytest
from fastapi.testclient import TestClient

from api.main import create_app
from shared.config import ROOT, Settings
from simulator.generate import CLIENTS, client_windows, test_windows, write_events

TOKEN = "test-token-that-is-long-enough"
test_windows.__test__ = False  # its name starts with "test_", but it isn't a test


@pytest.fixture
def settings(tmp_path):
    for client_id in CLIENTS:
        write_events(tmp_path / "data" / client_id / "events.csv", client_windows(client_id)[:120])
    write_events(tmp_path / "data" / "test" / "events.csv", test_windows()[::6])
    assert ROOT not in tmp_path.parents
    return Settings(_env_file=None, client_token=TOKEN, database_path=tmp_path / "test.db",
                    data_dir=tmp_path / "data")


@pytest.fixture
def server(settings):
    with TestClient(create_app(settings)) as client:
        yield client


@pytest.fixture
def signed_in(server):
    """Clients' view of the server: same app, with the token and base path set."""
    http = TestClient(server.app, base_url="http://testserver/api/federated/",
                      headers={"Authorization": f"Bearer {TOKEN}"})
    return http
