# Run RansomGuard FL

## You need
- Python 3.10 or newer
- Node.js 22.12 or newer, to build the dashboard

SQLite comes with Python, so there is nothing to install for it.

## Start it on Windows
```bat
python -m venv .venv
.venv\Scripts\activate
python -m pip install -r requirements.txt
python run.py
```
On macOS or Linux, use `source .venv/bin/activate` for the second line.

`run.py` creates `.env`, the sample data and the dashboard if they are missing. It then starts the server and three clients, and opens http://127.0.0.1:8000. Press Ctrl+C to stop everything.

## Demo
1. Select **Train model**. Fifteen rounds take about 20 seconds.
2. Compare the shared model with the machines that learned alone.
3. Select **Simulate attack** on a machine. An alert appears within about 10 seconds.
4. Read the reasons, then mark the alert as reviewed.

## Database
The tables are defined in `api/db.py` and created on first start.

| Table | Contents |
|---|---|
| `clients` | Each machine, its workload and the size of its local data |
| `runs` | Each training run and its status |
| `rounds` | Global model weights and test metrics for each round |
| `updates` | Bytes sent, the learning-alone metrics and any rejection |
| `alerts` | Risk, reasons and review status |

To use another file, set `DATABASE_PATH` in `.env`. To start again, stop the project and delete `ransomguard.db`, along with `ransomguard.db-wal` and `ransomguard.db-shm` if they exist.

## Other commands
| Command | Use |
|---|---|
| `python -m pytest` | Run the tests |
| `python -m experiments.federated` | Repeat the comparison on five random datasets |
| `python -m simulator.generate --force` | Recreate the sample data |
| `npm run dev` in `dashboard/` | Edit the dashboard with live reload while `run.py` is running |

## Limits to know about
- **All activity is synthetic**, including the live feed. The results show that the method works on this data, not that it would stop real ransomware.
- Each client's training data contains one type of attack, and the test set contains all three. This was chosen to show when sharing helps. If every machine had seen every attack, the gain would be smaller.
- All clients share one token, so a client that has it could pretend to be another.
- The dashboard has no login and traffic is not encrypted. The server therefore accepts connections only from this computer. Add login and TLS before changing `HOST`.
- Updates are checked for size and shape, but a subtle poisoned update could still pass.
