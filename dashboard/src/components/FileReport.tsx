import { useState, type ChangeEvent } from "react";
import { sampleUrl, simulateAttack, uploadReport, type FileReportData, type Machine } from "../api";
import { computerName, percent } from "../format";
import { Choice } from "./Choice";
import { StatusIcon } from "./FileCheck";
import { SecondOpinion } from "./SecondOpinion";

const MAX_BYTES = 25 * 1024 * 1024; // large enough to read the whole dataset and say why it is refused
const MAX_REPORT = 90_000; // a report describes one program; the server accepts no more

type Props = { machines: Machine[]; ready: boolean; act: (action: () => Promise<unknown>) => Promise<void> };

/** Upload a file's recorded facts, get a verdict and a report, then show what such an attack looks like. */
export function FileReport({ machines, ready, act }: Props) {
  const [file, setFile] = useState<{ name: string; data: FileReportData } | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const upload = async (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.currentTarget;
    const chosen = input.files?.[0];
    input.value = ""; // so that the same file can be chosen again
    if (!chosen) return;
    setFile(null);
    // Refused here, so that a program picked by mistake is never read or sent.
    if (!chosen.name.toLowerCase().endsWith(".csv")) {
      setProblem("Choose a sample report (a .csv file). Never upload a real program or real malware.");
      return;
    }
    if (chosen.size > MAX_BYTES) {
      setProblem(`${chosen.name} is larger than 25 MB. Choose a report about one program.`);
      return;
    }
    setProblem(null);
    setBusy(true);
    const text = await chosen.text();
    // Checked here, so that a whole dataset is never sent to the server.
    const records = text.split(/\r?\n/).filter((line) => line.trim()).length - 1;
    if (records > 1 || chosen.size > MAX_REPORT) {
      setProblem(
        records > 1
          ? `${chosen.name} has ${records.toLocaleString()} records, so it looks like a whole dataset. ` +
              "Upload a report about one program, such as the Ransomware sample above."
          : `${chosen.name} is too large to be a report about one program.`,
      );
      setBusy(false);
      return;
    }
    await act(async () => setFile({ name: chosen.name, data: await uploadReport(text) }));
    setBusy(false);
  };

  return (
    <>
      <div className="card uploader">
        <h3>Upload a file report</h3>
        <p className="quiet">
          A report lists what a program did in a safe test machine. It cannot run or harm anything.
          Download a sample from our dataset, then upload it.
        </p>
        <div className="controls tight">
          <a className="button" href={sampleUrl("ransomware")} download>Ransomware sample</a>
          <a className="button" href={sampleUrl("safe")} download>Safe sample</a>
          <a className="button" href={sampleUrl("other")} download>Other malware sample</a>
        </div>
        <label className="drop">
          <span>{busy ? "Checking…" : "Choose a report to check"}</span>
          <input type="file" accept=".csv" disabled={!ready || busy} onChange={upload} />
        </label>
        {!ready && <p className="quiet">Train the shared model on the Home page first.</p>}
        {problem && <p className="problem" role="alert">{problem}</p>}
      </div>
      {file && <Report name={file.name} data={file.data} machines={machines} act={act} />}
    </>
  );
}

function Report({ name, data, machines, act }: { name: string; data: FileReportData } & Pick<Props, "machines" | "act">) {
  const online = machines.filter((machine) => machine.online);
  const [picked, setPicked] = useState("");
  const target = online.find((machine) => machine.id === picked)?.id ?? online[0]?.id;
  const { dangerous, risk, actual, reasons, behaviour } = data;
  const right = actual === null ? null : dangerous === (actual !== "Safe program");

  return (
    <article className={`card report verdict ${dangerous ? "bad" : "good"}`} aria-labelledby="report-title">
      <h3 id="report-title" className="verdict-title">
        <StatusIcon bad={dangerous} />{dangerous ? "This file looks dangerous" : "This file looks safe"}
      </h3>
      <p role="status">Risk {percent(risk)} for {name}</p>

      <dl className="facts">
        <div><dt>File type</dt><dd>{data.type || "Unknown"}</dd></div>
        <div><dt>Fingerprint (MD5)</dt><dd>{data.md5}</dd></div>
        <div><dt>SHA-1</dt><dd>{data.sha1 || "Not given"}</dd></div>
        <div><dt>The dataset records it as</dt><dd>{actual ?? "Not one of our test files"}</dd></div>
        {right !== null && <div><dt>Was the model right?</dt><dd>{right ? "Yes" : "No, it got this one wrong"}</dd></div>}
      </dl>

      {data.second && <SecondOpinion opinion={data.second} />}

      <h4>What to do</h4>
      <p>{dangerous
        ? "Do not open it. Disconnect the computer it came from and tell whoever looks after your security."
        : "Nothing stands out. A safe result is not a guarantee, so only open files you expected."}</p>

      {reasons.length > 0 && (
        <>
          <h4>What raised the score most</h4>
          <ul>{reasons.map(({ label }) => <li key={label}>{label}</li>)}</ul>
        </>
      )}

      <h4>What it did when tested</h4>
      <div className="table-scroll">
        <table>
          <thead><tr><th scope="col">Action</th><th scope="col">This file</th><th scope="col">Typical safe file</th></tr></thead>
          <tbody>
            {behaviour.map(({ label, value, typical }) => (
              <tr key={label}>
                <th scope="row">{label}</th>
                <td>{Math.round(value).toLocaleString()}</td>
                <td>{Math.round(typical).toLocaleString()}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="noprint">
        <button onClick={() => window.print()}>Print or save as PDF</button>
        {dangerous && target && (
          <div className="demo">
            <h4>Show what an attack looks like</h4>
            <p className="quiet">
              This starts made-up ransomware activity on one computer. The uploaded file is not run.
            </p>
            <Choice name="target" legend="Computer" value={target} onChange={setPicked}
              options={online.map((machine) => [machine.id, computerName(machine.id)] as [string, string])} />
            <button className="solid" onClick={async () => {
              await act(() => simulateAttack(target, "rename_burst"));
              window.location.hash = "#/monitor";
            }}>
              Simulate the attack and watch
            </button>
          </div>
        )}
      </div>
    </article>
  );
}
