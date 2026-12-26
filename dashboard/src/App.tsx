import { useState, type ReactNode } from "react";
import { startTraining, type Run } from "./api";
import { AttackHistory } from "./components/AttackHistory";
import { AttackPopup } from "./components/AttackPopup";
import { FileCheck } from "./components/FileCheck";
import { Guard } from "./components/Guard";
import { Learning } from "./components/Learning";
import { Monitor } from "./components/Monitor";
import { Network } from "./components/Network";
import { Research } from "./components/Research";
import { TrainingData } from "./components/TrainingData";
import { percent } from "./format";
import { PAGES, useRoute } from "./useRoute";
import { useSnapshot } from "./useSnapshot";

const PITCH: { title: ReactNode; text: string } = {
  title: <>Computers learn to spot ransomware <mark>together</mark></>,
  text: "Each one keeps its own data and shares only what its model learned.",
};

/** The main result in one sentence, or the pitch when there is no clear result to report. */
function headline(run: Run | null): typeof PITCH {
  const last = run?.status === "completed" ? run.rounds.at(-1) : undefined;
  const alone = last ? Object.values(last.alone).map((models) => models.files.recall) : [];
  if (!last || alone.length === 0) return PITCH;
  const together = percent(last.federated.files.recall);
  const best = percent(Math.max(...alone));
  if (last.federated.files.recall <= Math.max(...alone) || together === best) return PITCH;
  return {
    title: <>Learning together catches <mark>{together} of malware</mark></>,
    text: `The best computer learning alone catches ${best}. Each one keeps its own data and shares only what its model learned.`,
  };
}

export function App() {
  const { snapshot, history, connected, refresh } = useSnapshot();
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const page = useRoute();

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
  const { title, text } = headline(run);

  return (
    <>
      <header className="topbar">
        <div className="wrap">
          <p className="brand">
            <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" aria-hidden="true">
              <path d="M10 1.5 17.5 4v6c0 4.5-3 7-7.5 8.5C5.5 17 2.5 14.5 2.5 10V4z" /><path d="m6.5 9.8 2.5 2.5 4.5-4.6" strokeLinecap="round" />
            </svg>
            RansomGuard FL
          </p>
          <nav aria-label="Pages">
            {PAGES.map(([id, name]) => (
              <a key={id} href={`#/${id}`} aria-current={page === id ? "page" : undefined}>{name}</a>
            ))}
          </nav>
          <p className={connected ? "online" : "online down"}>
            <i />{connected ? `${machines.filter((m) => m.online).length} of ${machines.length} online` : "Server not reachable"}
          </p>
        </div>
      </header>

      {(!connected || error) && (
        <p className="banner" role="alert">
          {error ?? <>Can’t reach the server. Check that <code>python run.py</code> is still running.</>}
        </p>
      )}

      <main className={page ? "page" : undefined}>
        {page === "" && <>
        <div>
          <div className="intro">
            <h1>{title}</h1>
            <p className="lede">{text}</p>
            <div className="train">
              <button className="primary" disabled={!connected || training || starting} onClick={async () => {
                setStarting(true);
                await act(() => startTraining());
                setStarting(false);
              }}>
                {training ? "Training…" : ready ? "Train again" : "Start training"}
              </button>
              <a className="button" href="#/monitor">Open the live monitor</a>
              {training && (
                <div className="progress">
                  <progress max={run.total_rounds} value={run.rounds.length} aria-label="Training progress" />
                  <p>Round {Math.min(run.rounds.length + 1, run.total_rounds)} of {run.total_rounds}</p>
                </div>
              )}
              {run?.status === "failed" && <p>Training stopped. {run.message}</p>}
            </div>
            <Guard />
          </div>
          <div className="preview">
            <Network machines={machines} progress={snapshot?.progress ?? null} />
            {last && (
              <dl className="figures">
                <div><dt>of ransomware files caught</dt><dd>{percent(last.federated.files.ransomware_recall)}</dd></div>
                <div><dt>of safe files wrongly flagged</dt><dd>{percent(last.federated.files.false_positive_rate)}</dd></div>
                <div><dt>of simulated attacks spotted</dt><dd>{percent(last.federated.activity.recall)}</dd></div>
              </dl>
            )}
          </div>
        </div>
        <ul className="pages">
          {PAGES.slice(1).map(([id, name, about]) => (
            <li key={id}><a className="card" href={`#/${id}`}><strong>{name}</strong>{about}</a></li>
          ))}
        </ul>
        </>}
        {page === "history" && <AttackHistory machines={machines} alerts={snapshot?.alerts ?? []} />}
        {page === "research" && <Research connected={connected} />}
        {page === "data" && <TrainingData connected={connected} />}
        {page === "learning" && <Learning run={run} learners={machines.map((m) => m.id)} />}
        {page === "check" && <FileCheck machines={machines} ready={ready} act={act} />}
        {page === "monitor" && (
          <Monitor machines={machines} history={history} alerts={snapshot?.alerts ?? []} ready={ready} act={act} />
        )}
      </main>
      {snapshot && <AttackPopup alerts={snapshot.alerts} act={act} />}
      <footer>A demonstration. It does not yet protect real computers.</footer>
    </>
  );
}
