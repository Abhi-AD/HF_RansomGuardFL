import { useState } from "react";
import { startTraining } from "./api";
import { Alerts } from "./components/Alerts";
import { Computers } from "./components/Computers";
import { FileCheck } from "./components/FileCheck";
import { Results } from "./components/Results";
import { useSnapshot } from "./useSnapshot";

export function App() {
  const { snapshot, connected, refresh } = useSnapshot();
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
  const machines = snapshot?.machines ?? [];
  const training = run?.status === "running";
  // A machine only has a risk score once it holds a finished model.
  const ready = run?.status === "completed" || machines.some((m) => m.risk !== null);
  const last = run?.rounds.at(-1);

  return (
    <>
      <header>
        <p className="brand">RansomGuard FL</p>
        <h1>Computers learn to spot ransomware together</h1>
        <p>Each one keeps its own data. Only what it learned is shared.</p>
      </header>

      <main>
        {!connected && (
          <p className="banner" role="alert">
            Can’t reach the server. Check that <code>python run.py</code> is still running.
          </p>
        )}
        {error && <p className="banner" role="alert">{error}</p>}

        <section aria-labelledby="train">
          <h2 id="train"><span aria-hidden="true">1</span>Train the protection</h2>
          <button className="primary" disabled={!connected || training || starting} onClick={async () => {
            setStarting(true);
            await act(() => startTraining());
            setStarting(false);
          }}>
            {training ? "Training…" : ready ? "Train again" : "Start training"}
          </button>
          {training && (
            <>
              <progress max={run.total_rounds} value={run.rounds.length} aria-label="Training progress" />
              <p className="hint" role="status">Round {Math.min(run.rounds.length + 1, run.total_rounds)} of {run.total_rounds}</p>
            </>
          )}
          {run?.status === "failed" && <p className="hint">Training stopped. {run.message}</p>}
          {last && <Results round={last} />}
        </section>

        <section aria-labelledby="check">
          <h2 id="check"><span aria-hidden="true">2</span>Check a file</h2>
          <FileCheck ready={ready} act={act} />
        </section>

        <section aria-labelledby="watch">
          <h2 id="watch"><span aria-hidden="true">3</span>Watch the computers</h2>
          <Computers machines={machines} ready={ready} act={act} />
          <Alerts alerts={snapshot?.alerts ?? []} act={act} />
        </section>

        <footer>A demonstration. It does not yet protect real computers.</footer>
      </main>
    </>
  );
}
