import { useEffect, useState } from "react";
import { getResearch, type Research as Report, type Scores } from "../api";
import { RocChart } from "../charts/RocChart";
import { RoundsChart } from "../charts/RoundsChart";
import { percent, TOGETHER } from "../format";
import { Choice } from "./Choice";
import { ConfusionMatrix } from "./ConfusionMatrix";
import { StatCards } from "./StatCards";

const MEASURES: [keyof Scores, string][] = [
  ["accuracy", "Accuracy"], ["precision", "Precision"], ["recall", "Recall"], ["f1", "F1 score"],
];
const fine = (value: number) => `${(value * 100).toFixed(1)}%`;

/** The federated model from notebook 04, its results and how far to trust them. */
export function Research({ connected }: { connected: boolean }) {
  const [report, setReport] = useState<Report | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    getResearch().then(
      (result) => { setReport(result); setError(null); },
      (problem) => setError(problem instanceof Error ? problem.message : "Something went wrong"),
    );
  }, [connected]);

  return (
    <section id="research" aria-labelledby="research-title">
      <h2 id="research-title">Our <mark>research model</mark></h2>
      {report ? <Results report={report} /> : (
        <p className="lede">{error ? `The results could not be loaded: ${error}` : "Loading the results."}</p>
      )}
    </section>
  );
}

function Results({ report }: { report: Report }) {
  const { setup, federated, new_programs: fresh, kinds, rounds, others } = report;
  const [measure, setMeasure] = useState<keyof Scores>("accuracy");
  const label = MEASURES.find(([id]) => id === measure)![1];
  const models = [{ name: "Federated network", ...federated }, ...others].sort((a, b) => b[measure] - a[measure]);
  const repeated = report.repeated_test_files;

  return (
    <>
      <p className="lede">
        A neural network trained with FedAvg by {setup.clients} simulated computers in our ML notebooks. It is separate
        from the smaller model this app trains live.
      </p>

      <StatCards stats={[
        { label: "Accuracy", value: fine(federated.accuracy), note: `Right answers on ${setup.test_files.toLocaleString()} test files.` },
        { label: "Malware caught", value: fine(federated.recall), note: "Recall: of all malware, how much it found." },
        { label: "Alarms that were real", value: fine(federated.precision), note: "Precision: of what it flagged, how much was malware." },
        { label: "ROC AUC", value: federated.auc.toFixed(3), note: "1 is perfect, 0.5 is guessing." },
      ]} />

      <div className="card honest">
        <h3>How far to trust these figures</h3>
        <p>
          On the {fresh.files.toLocaleString()} test files whose program it had never seen, accuracy
          is <strong>{fine(fresh.accuracy)}</strong> and it catches <strong>{fine(fresh.recall)}</strong> of malware.
        </p>
        <ul>
          <li>{repeated.toLocaleString()} of the {setup.test_files.toLocaleString()} test files are programs that also appear in training.</li>
          {report.verdict_features.length > 0 && (
            <li>Its inputs include the test machine’s own verdicts ({report.verdict_features.join(", ")}), which make the job much easier.</li>
          )}
          <li>Every computer saw safe and malicious files in equal numbers, so it does not show what learning from very different data does.</li>
        </ul>
        <p className="quiet">
          The <a href="#/learning">live model</a> avoids all three, so its lower figures are the ones to expect on new files.
        </p>
      </div>

      <div className="charts even">
        <figure className="card">
          <figcaption>
            <h3>Learning round by round</h3>
            <p>{label} after each of {setup.rounds} rounds</p>
          </figcaption>
          <div className="controls tight">
            <Choice name="measure" legend="Measure" options={MEASURES} value={measure} onChange={setMeasure} />
          </div>
          <RoundsChart series={[{ id: TOGETHER, values: rounds.map((r) => r[measure]) }]} totalRounds={setup.rounds} label={label} />
        </figure>
        <figure className="card">
          <figcaption>
            <h3>Catching more against false alarms</h3>
            <p>ROC curve. The closer to the top left, the better.</p>
          </figcaption>
          <RocChart points={report.roc} area={federated.auc} />
        </figure>
        <figure className="card">
          <figcaption>
            <h3>Right and wrong answers</h3>
            <p>All {setup.test_files.toLocaleString()} test files</p>
          </figcaption>
          <ConfusionMatrix confusion={federated.confusion} />
        </figure>
        <figure className="card">
          <figcaption>
            <h3>Flagged, by kind of file</h3>
            <p>Higher is better for malware and lower is better for safe files.</p>
          </figcaption>
          <ul className="targets">
            {kinds.map(({ name, files, flagged }) => (
              <li key={name}>
                <p>
                  <span>{name === "Benign" ? "Safe programs" : name}</span>
                  <span><strong>{fine(flagged / files)}</strong> <span className="quiet">{flagged.toLocaleString()} of {files.toLocaleString()}</span></span>
                </p>
                <i style={{ width: percent(flagged / files), background: name === "Benign" ? "var(--good)" : "var(--bad)" }} />
              </li>
            ))}
          </ul>
        </figure>
      </div>

      <div className="card table-scroll compare">
        <table>
          <caption>Against models that see all the data in one place, sorted by {label.toLowerCase()}</caption>
          <thead>
            <tr><th scope="col">Model</th>{MEASURES.map(([id, name]) => <th key={id} scope="col">{name}</th>)}</tr>
          </thead>
          <tbody>
            {models.map((model) => (
              <tr key={model.name} className={model.name === "Federated network" ? "picked" : undefined}>
                <th scope="row">{model.name}</th>
                {MEASURES.map(([id]) => <td key={id}>{fine(model[id])}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ol className="steps">
        <li><strong>1. Split the data.</strong> {setup.train_files.toLocaleString()} files to learn from, shared equally between {setup.clients} computers.</li>
        <li><strong>2. Learn locally.</strong> Each trains a {setup.layers.join(" → ")} network on {setup.features} numbers for {setup.local_epochs} passes.</li>
        <li><strong>3. Average.</strong> The weights are combined by size (FedAvg), {setup.rounds} times over.</li>
      </ol>
    </>
  );
}
