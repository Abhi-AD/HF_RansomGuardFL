"""Starts the whole project: server, dashboard and three clients.

    python run.py
"""
import argparse
import importlib.util
import secrets
import shutil
import socket
import subprocess
import sys
import time
import webbrowser
from pathlib import Path

ROOT = Path(__file__).resolve().parent
DASHBOARD = ROOT / "dashboard"
PACKAGES = ("numpy", "sklearn", "fastapi", "uvicorn", "httpx", "pydantic_settings")


def check_packages() -> None:
    if any(importlib.util.find_spec(name) is None for name in PACKAGES):
        sys.exit("Some Python packages are missing. Run: python -m pip install -r requirements.txt")


def create_env_file() -> None:
    env = ROOT / ".env"
    if not env.exists():
        text = (ROOT / ".env.example").read_text(encoding="utf-8")
        text = text.replace("CLIENT_TOKEN=\n", f"CLIENT_TOKEN={secrets.token_urlsafe(32)}\n")
        env.write_text(text, encoding="utf-8")
        print("Created .env with a new client token")


def build_dashboard() -> None:
    built = DASHBOARD / "dist" / "index.html"
    sources = [p for p in DASHBOARD.glob("*.*") if p.is_file()]
    sources += [p for p in (DASHBOARD / "src").rglob("*") if p.is_file()]
    if built.exists() and built.stat().st_mtime >= max(p.stat().st_mtime for p in sources):
        return
    npm = shutil.which("npm")  # finds npm.cmd on Windows
    if npm is None:
        sys.exit("The dashboard needs Node.js 22 or newer. Install it from https://nodejs.org")
    print("Building the dashboard. The first time takes a minute.")
    for command in (["ci"], ["run", "build"]):
        if subprocess.run([npm, *command], cwd=DASHBOARD).returncode:
            sys.exit(f"npm {' '.join(command)} failed. See the messages above.")


def port_in_use(host: str, port: int) -> bool:
    with socket.socket() as probe:
        probe.settimeout(0.5)
        return probe.connect_ex((host, port)) == 0


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--no-browser", action="store_true", help="don't open the dashboard")
    args = parser.parse_args()

    check_packages()
    create_env_file()
    from shared.config import get_settings
    from simulator.generate import CLIENTS, generate

    settings = get_settings()
    if port_in_use(settings.host, settings.port):
        sys.exit(f"Port {settings.port} is in use. Stop that program or change PORT in .env.")
    generate(settings.data_root)
    build_dashboard()

    processes: list[subprocess.Popen] = []

    def start(*arguments: str) -> None:
        processes.append(subprocess.Popen([sys.executable, "-m", *arguments], cwd=ROOT))

    try:
        start("api.main")
        while not port_in_use(settings.host, settings.port):
            if processes[0].poll() is not None:
                sys.exit("The server stopped. See the message above.")
            time.sleep(0.2)
        for client_id in CLIENTS:
            start("client.fl_client", client_id)
        print(f"\nDashboard: {settings.server_url}\nPress Ctrl+C to stop.\n")
        if not args.no_browser:
            webbrowser.open(settings.server_url)
        while processes[0].poll() is None:
            time.sleep(0.5)
        sys.exit("The server stopped. See the message above.")
    except KeyboardInterrupt:
        print("\nStopping")
    finally:
        for process in processes:
            process.terminate()
        for process in processes:
            process.wait(timeout=10)


if __name__ == "__main__":
    main()
