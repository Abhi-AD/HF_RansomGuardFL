# RansomGuard FL

**Computers learn to spot ransomware together. Each keeps its own data and shares only what its model learned.**

A hackathon prototype using federated learning. It is a demonstration, not a security product.

## What it does

1. **Trains** a shared model across three simulated computers with Federated Averaging (FedAvg).
2. **Checks a file** the model has never seen and says "Looks dangerous" or "Looks safe".
3. **Watches activity** on each computer and raises an alert during a simulated attack.

## How it works

```
3 clients  -- weights, scores, alerts -->  coordinator (FastAPI + SQLite)  <-->  React dashboard
3 clients  <-- global model, tasks -----  coordinator
```

- Clients poll the server, so they need no open ports.
- Each round, every client trains on its own data and sends new weights.
- The server rejects malformed or oversized updates and any that make its check set clearly worse, then averages the rest. A client's example count cannot weigh more than the middle one.
- Training runs for 25 rounds. Both models train in the same rounds.

### The two models

| | File scanner | Activity monitor |
|---|---|---|
| Judges | One program | 10 seconds of file activity |
| Data | `ML/Dataset/ransom.csv` | Synthetic events from `simulator/` |
| Network | 905 inputs, 32 hidden, 1 output | 8 inputs, 16 hidden, 1 output |

Both are small scikit-learn neural networks.

### How the dataset is used

1. One row is kept per file hash: 13,903 files.
2. 20% are held back for testing and another 10% for the server to check updates with. No client trains on either.
3. The rest are shared out. All clients get safe files, and each gets one kind of attack:

| Client | Shown as | Malware it learns from |
|---|---|---|
| `client_1` | Office computer | Ransomware |
| `client_2` | Developer computer | Remote-access trojans (RAT) |
| `client_3` | File server | Stealers and other trojans |

4. Inputs are program header fields and counts of sandbox behaviour (registry, network, processes, libraries).
5. Sandbox verdict columns such as `processes_malicious` are **not** used, because they nearly give the answer away.

### How the simulated attack works

No files are touched and no malware runs. A client generates made-up activity records for five windows. Two windows in a row with risk 0.8 or higher raise one alert. The three patterns are:

- **Encrypt and rename:** files overwritten with scrambled data, then renamed
- **Encrypt in place:** files overwritten, names unchanged
- **Copy, then delete:** an encrypted copy is created and the original deleted

## Results

Tested on data not used for training.

**File scanner** (average of 3 runs)

| Who learned | Ransomware caught | All malware caught | Safe wrongly flagged |
|---|---|---|---|
| All together | 89% | 84% | 5% |
| Office computer alone | 98% | 62% | 4% |
| Developer computer alone | 38% | 64% | 2% |
| File server alone | 39% | 71% | 5% |

**Activity monitor, synthetic data** (average of 5 runs)

| Who learned | Attacks caught | Safe wrongly flagged |
|---|---|---|
| All together | 97% | 0.4% |
| Office computer alone | 65% | 3% |
| Developer computer alone | 99% | 20% |
| File server alone | 44% | 10% |

The claim to make is that sharing gives **broader protection**. The office computer alone catches more ransomware, but misses more than a third of all malware.

## The research model

`ML/src/04_federated_learning.ipynb` trains a second, larger federated model (68 → 128 → 64 → 1, three clients, five FedAvg rounds) on `features.csv`. The **Research** page shows its results, and **Check a file** shows its verdict as a second opinion.

| Test files | Accuracy | Malware caught | Alarms that were real |
|---|---|---|---|
| All 4,351, as the notebook reports | 98.3% | 99.0% | 97.5% |
| The 2,436 whose program it never saw | 97.7% | 98.5% | 96.8% |

Do not compare these with the live results above. 1,915 of its test files are programs that also appear in its training files, its inputs include the sandbox's own verdicts (`processes_malicious`, `files_malicious` and two more), and each client saw every kind of malware in equal numbers. The live models avoid all three.

After running the notebooks again, refresh what the app reads:

```
python ML/src/06_export_dashboard.py
```

The app does not need PyTorch and never loads a `.pkl` file: the export reads the saved weights with a loader that accepts only tensors, rebuilds the preprocessing, and stops if it cannot reproduce the notebook's accuracy.

## Run it (Windows, Command Prompt)

Needs Python 3.10+ and Node.js 22.12+.

```bat
python -m venv .venv
.venv\Scripts\activate
python -m pip install -r requirements.txt
python run.py
```

Open the address it prints, normally http://127.0.0.1:8000. Press Ctrl+C to stop.

**Demo:** Start training, open the learning-together comparison, try a ransomware file and a safe file, then simulate an attack.

Run the tests with `python -m pytest`. Repeat the results with `python -m experiments.federated` (activity) or `python -m experiments.federated --model files`.

## Project layout

| Path | Contents |
|---|---|
| `run.py` | Starts the server, three clients and the dashboard |
| `shared/` | Settings, models, features, dataset split, metrics |
| `client/` | Local training, detection and the client process |
| `coordinator/` | Training rounds and FedAvg |
| `api/` | FastAPI routes and SQLite access |
| `simulator/` | Synthetic normal and attack activity |
| `dashboard/` | React and TypeScript screen |
| `experiments/` | Shared-versus-alone comparisons |
| `tests/` | Automated tests |
| `ML/` | Research notebooks, dataset and results. The app reads the CSV files and the exported `ml1_*` files |
| `docs/SETUP.md` | Longer setup notes |

## Limits

- The file scanner judges rows of the dataset. It cannot scan your own files.
- The activity monitor uses synthetic data and does not watch a real computer.
- There is no dashboard login or TLS, so the server accepts only local connections.
- All clients share one token. The update checks stop a single large poisoned update, but not small changes spread over many rounds or clients working together.
- Each client was deliberately given one kind of attack. If every client had seen every attack, the gain from sharing would be smaller.
- There is no secure aggregation or differential privacy.
- Each client sends about 7 MB of model updates per training run, so do not claim bandwidth savings.
- The dataset's source and license are unknown.
