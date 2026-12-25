import { useState } from "react";
import { startTraining, type Run } from "./api";
import { Alerts } from "./components/Alerts";
import { MachineCard } from "./components/MachineCard";
import { Results } from "./components/Results";
import { useSnapshot } from "./useSnapshot";

function status(run: Run | null): string {
  if (!run) return "No model yet. Train one to start detecting.";
  if (run.status === "running") {
    return `Training round ${Math.min(run.rounds.length + 1, run.total_rounds)} of ${run.total_rounds}`;
  }
  if (run.status === "failed") return `Training stopped. ${run.message ?? ""}`;
  return `Model ready after ${run.total_rounds} rounds. All machines are using it.`;
}

export function App() {
  const { snapshot, connected, refresh } = useSnapshot();
  const [rounds, setRounds] = useState(15);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const act = async (action: () => Promise<unknown>) => {
    setError(null);
    try {
      await action();
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "Something went wrong");
    }
    await refresh();
  };

  const run = snapshot?.run ?? null;
  const training = run?.status === "running";
  const trained = run?.status === "completed" || (snapshot?.machines.some((m) => m.risk !== null) ?? false);

  return (
    <>
      <header>
        <div className="header-inner">
          <div>
            <h1>RansomGuard FL</h1>
            <p role="status">{snapshot ? status(run) : "Connecting"}</p>
          </div>
          <form
            onSubmit={async (event) => {
              event.preventDefault();
              setStarting(true);
              await act(() => startTraining(rounds));
              setStarting(false);
            }}
          >
            <label>
              Rounds
              <input type="number" min={1} max={50} required value={rounds}
                onChange={(event) => setRounds(event.target.valueAsNumber || 1)} />
            </label>
            <button className="primary" disabled={!connected || training || starting}>
              {training ? "Training" : run ? "Train again" : "Train model"}
            </button>
          </form>
          {training && (
            <progress max={run.total_rounds} value={run.rounds.length} aria-label="Training progress" />
          )}
        </div>
      </header>

      <main>
        {!connected && (
          <p className="banner" role="alert">
            Can’t reach the server. Check that <code>python run.py</code> is still running.
          </p>
        )}
        {error && <p className="banner" role="alert">{error}</p>}

        <section aria-labelledby="machines">
          <h2 id="machines">Raw logs stay on each machine</h2>
          <div className="machines">
            {snapshot?.machines.map((machine) => (
              <MachineCard key={machine.id} machine={machine} trained={trained} act={act} />
            ))}
            {snapshot?.machines.length === 0 && <p className="empty">Waiting for machines to connect.</p>}
          </div>
        </section>

        <div className="columns">
          <Results run={run} />
          <Alerts alerts={snapshot?.alerts ?? []} act={act} />
        </div>
        <footer>
          All activity here is simulated. No real files are touched and no malware is used.
        </footer>
      </main>
    </>
  );
}
