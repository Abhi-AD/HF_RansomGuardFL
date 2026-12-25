import { useState } from "react";
import { checkFile, type FileKind, type FileResult, type Machine } from "../api";
import { isSafe, VerdictChart } from "../charts/VerdictChart";
import { FileReport } from "./FileReport";
import { SecondOpinion } from "./SecondOpinion";

const CHOICES: [FileKind, string][] = [
  ["ransomware", "Ransomware file"],
  ["safe", "Safe file"],
  ["other", "Other malware"],
];
const BATCH: FileKind[] = ["safe", "ransomware", "safe", "other", "safe", "ransomware", "safe", "other", "safe", "ransomware"];
const KEEP = 60;

type Props = { machines: Machine[]; ready: boolean; act: (action: () => Promise<unknown>) => Promise<void> };

export function FileCheck({ machines, ready, act }: Props) {
  const [results, setResults] = useState<FileResult[]>([]);
  const [busy, setBusy] = useState(false);

  const check = async (kinds: FileKind[]) => {
    setBusy(true);
    await act(async () => {
      for (const kind of kinds) {
        const result = await checkFile(kind);
        setResults((previous) => [...previous, result].slice(-KEEP));
      }
    });
    setBusy(false);
  };

  const latest = results.at(-1);
  const right = results.filter((result) => result.correct).length;

  return (
    <section id="check" aria-labelledby="check-title">
      <h2 id="check-title">Check a file it has <mark>never seen</mark></h2>
      <p className="lede">
        These are recorded details of real programs, so nothing is run on your computer.
      </p>

      <FileReport machines={machines} ready={ready} act={act} />

      <h3 className="quick">Or check one straight away</h3>
      <div className="controls tight">
        {CHOICES.map(([kind, label]) => (
          <button key={kind} disabled={!ready || busy} onClick={() => check([kind])}>{label}</button>
        ))}
        <button disabled={!ready || busy} onClick={() => check(BATCH)}>Check 10 mixed files</button>
      </div>

      <div className="charts even">
        <div aria-live="polite">{latest ? <Verdict result={latest} /> : (
          <p className="card placeholder">Pick a file. The verdict and the reasons for it appear here.</p>
        )}</div>
        <figure className="card">
          <figcaption>
            <h3>{results.length === 0 ? "Files checked so far"
              : `The model was right on ${right} of ${results.length} ${results.length === 1 ? "file" : "files"}`}</h3>
            <ul className="legend">
              <li><svg width="14" height="14" className="file harmful" aria-hidden="true"><path d="M7 0.5 13.5 7 7 13.5 0.5 7z" /></svg>Really malware</li>
              <li><svg width="14" height="14" className="file safe" aria-hidden="true"><circle cx="7" cy="7" r="5" /></svg>Really safe</li>
            </ul>
          </figcaption>
          <VerdictChart results={results} />
        </figure>
      </div>
    </section>
  );
}

function Verdict({ result }: { result: FileResult }) {
  const { dangerous, reasons, correct } = result;
  return (
    <div className={`card verdict ${dangerous ? "bad" : "good"}`}>
      <p className="verdict-title">
        <StatusIcon bad={dangerous} />{dangerous ? "Looks dangerous" : "Looks safe"}
      </p>
      <p>{result.name}, risk {Math.round(result.risk * 100)} out of 100</p>
      <p>
        It really was {isSafe(result) ? "a safe program" : result.actual === "RAT" ? "a remote-access trojan" : result.actual.toLowerCase()}.{" "}
        <strong>{correct ? "The model was right." : "The model got this one wrong."}</strong>
      </p>
      {result.second && <SecondOpinion opinion={result.second} />}
      {reasons.length > 0 && (
        <div className="reasons">
          <h3>What raised the score</h3>
          {reasons.map(({ label, value, typical }) => (
            <div key={label}>
              <p>{label}</p>
              <Bar value={value} most={value} name="This file" strong />
              <Bar value={typical} most={value} name="Typical safe file" />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/** `most` is the larger of the pair, because a reason is always above the typical value. */
function Bar({ value, most, name, strong }: { value: number; most: number; name: string; strong?: boolean }) {
  return (
    <div className={strong ? "bar strong" : "bar"}>
      <span>{name}</span>
      <span className="track"><i style={{ width: `${(value / most) * 100}%` }} /></span>
      <span className="value">{Math.round(value).toLocaleString()}</span>
    </div>
  );
}

export function StatusIcon({ bad }: { bad: boolean }) {
  return (
    <svg className="status-icon" viewBox="0 0 20 20" aria-hidden="true">
      {bad ? <path d="M10 1.5 19 18H1z" fill="currentColor" /> : <circle cx="10" cy="10" r="9" fill="currentColor" />}
      <path d={bad ? "M10 7v5M10 14.8v0.2" : "m6 10.2 2.8 2.8 5.4-5.5"} fill="none"
        stroke="var(--surface)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
