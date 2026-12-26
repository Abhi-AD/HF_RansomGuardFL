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
1. On **Home**, select **Start training**. 25 rounds take about 30 seconds.
2. On **Data**, under **What the training data looks like**, pick a feature and compare its values between the targets.
3. On **Learning**, under **Is learning together better than learning alone?**, compare the lines, then switch to the activity monitor.
4. On **Check a file**, under **Check a file it has never seen**, try a ransomware file and a safe one, then **Check 10 mixed files**. To show the report, download a ransomware sample, upload it, and use **Simulate the attack and watch**.
5. On **Research**, show the notebook model's results, then read **How far to trust these figures** aloud before anyone asks.
6. On **Live monitor**, under **Watch the computers live**, pick an attack and simulate it. An alert appears within about 10 seconds. The status at the top and the incident log are on the same **Live monitor** page. Then open **History**: when the attacks happened and where. Its locations are examples, not real ones.

## The two models
| Model | Judges | Trained on |
|---|---|---|
| File scanner | One program: its header and what it did in a sandbox | `ML/Dataset/ransom.csv` |
| Activity monitor | 10 seconds of file activity on a computer | Synthetic events |

Both are trained in the same rounds. The dataset is split by file hash, so no file is in both training and testing. Each machine gets safe files and one kind of attack. Sandbox verdict columns such as `processes_malicious` are never used, because they nearly give the answer away (`shared/filefeatures.py`).

The live models train on `ML/Dataset/ransom.csv`. The **Research** page and the second opinion on **Check a file** use the model from notebook 04, exported by `python ML/src/06_export_dashboard.py`. The app does not load `ML/models/*.pkl`. The dashboard also shows `ML/results/features.csv` and `target.csv`, which `02_preprocessing.ipynb` prepares from that dataset.

## Database
The tables are defined in `api/db.py` and created on first start.

| Table | Contents |
|---|---|
| `clients` | Each machine, its workload and the size of its local data |
| `runs` | Each training run and its status |
| `rounds` | Global model weights and test metrics for each round |
| `updates` | Bytes sent, the learning-alone metrics and any rejection |
| `alerts` | Risk, reasons and review status |

A database from the earlier version is renamed to `ransomguard.db.v1.bak`, and a new one is created.

To use another file, set `DATABASE_PATH` in `.env`. To start again, stop the project and delete `ransomguard.db`, along with `ransomguard.db-wal` and `ransomguard.db-shm` if they exist.

## Other commands
| Command | Use |
|---|---|
| `python -m pytest` | Run the tests |
| `python -m experiments.federated` | Repeat the activity monitor comparison |
| `python -m experiments.federated --model files` | Repeat the file scanner comparison |
| `python -m simulator.generate --force` | Recreate the sample data |
| `npm run dev` in `dashboard/` | Edit the dashboard with live reload while `run.py` is running |

## Limits to know about
- **The activity monitor uses synthetic data**, including the live feed.
- **The file scanner can't scan your own files.** It judges held-out rows of the dataset. A real product would need a sandbox and the same feature extractor.
- The dataset's source and licence are not recorded.
- Each machine's training data contains one kind of attack, and the test set contains all of them. This was chosen to show when sharing helps. If every machine had seen every attack, the gain would be smaller.
- All clients share one token, so a client that has it could pretend to be another.
- The dashboard has no login and traffic is not encrypted. The server therefore accepts connections only from this computer. Add login and TLS before changing `HOST`.
- The server refuses updates that are too large or that make its check set clearly worse (10 points or more), and no computer can claim more weight than the middle one. An attacker who makes small changes over many rounds, or two who work together, could still get through.
