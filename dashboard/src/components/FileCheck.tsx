import { useState } from "react";
import { checkFile, type FileKind, type FileResult } from "../api";

const CHOICES: [FileKind, string][] = [
  ["ransomware", "Try a ransomware file"],
  ["safe", "Try a safe file"],
  ["other", "Try other malware"],
];

type Props = { ready: boolean; act: (action: () => Promise<unknown>) => Promise<void> };

export function FileCheck({ ready, act }: Props) {
  const [result, setResult] = useState<FileResult | null>(null);
  const [busy, setBusy] = useState(false);

  const check = async (kind: FileKind) => {
    setBusy(true);
    await act(async () => setResult(await checkFile(kind)));
    setBusy(false);
  };

  return (
    <>
      <p className="hint">
        The model judges a file it has never seen. These are recorded details of real programs, so
        nothing is run on your computer.
      </p>
      <div className="choices">
        {CHOICES.map(([kind, label]) => (
          <button key={kind} disabled={!ready || busy} onClick={() => check(kind)}>{label}</button>
        ))}
      </div>
      {!ready && <p className="hint">Train the protection first.</p>}

      <div aria-live="polite">
        {result && (
          <div className={`verdict ${result.dangerous ? "bad" : "good"}`}>
            <p className="verdict-title">{result.dangerous ? "Looks dangerous" : "Looks safe"}</p>
            <p>{result.name} · risk {Math.round(result.risk * 100)} out of 100</p>
            {result.reasons.length > 0 && (
              <ul>
                {result.reasons.map((item) => (
                  <li key={item.label}>
                    {item.label}: {item.value.toLocaleString()} (a typical safe file: {Math.round(item.typical).toLocaleString()})
                  </li>
                ))}
              </ul>
            )}
            <p className="truth">
              It really was: {result.actual === "Benign" ? "a safe program" : result.actual}.{" "}
              <strong>{result.correct ? "The model was right." : "The model got this one wrong."}</strong>
            </p>
          </div>
        )}
      </div>
    </>
  );
}
