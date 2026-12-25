import { useState } from "react";
import type { ByModel, Metrics, Round, Run } from "../api";
import { RoundsChart, type Series } from "../charts/RoundsChart";
import { TradeoffChart } from "../charts/TradeoffChart";
import { computerName, learnerName, percent, TOGETHER } from "../format";
import { Choice } from "./Choice";
import { Key } from "./Key";

type Model = keyof ByModel;
type Measure = "recall" | "ransomware_recall" | "false_positive_rate";

const MODELS: [Model, string][] = [["files", "File scanner"], ["activity", "Activity monitor"]];
const MEASURES: Record<Model, [Measure, string][]> = {
  files: [
    ["recall", "All malware caught"],
    ["ransomware_recall", "Ransomware caught"],
    ["false_positive_rate", "Safe wrongly flagged"],
  ],
  activity: [["recall", "Attacks caught"], ["false_positive_rate", "Safe wrongly flagged"]],
};

/** Compares the shared model with each computer learning alone, over time and at the end. */
export function Learning({ run, learners }: { run: Run | null; learners: string[] }) {
  const [model, setModel] = useState<Model>("files");
  const [wanted, setMeasure] = useState<Measure>("recall");

  const measures = MEASURES[model];
  const [measure, label] = measures.find(([id]) => id === wanted) ?? measures[0]!;
  // The second chart already has false alarms on one axis, so it needs a "caught" measure.
  const [caught, caughtLabel] = measure === "false_positive_rate" ? measures[0]! : [measure, label];

  const rounds = run?.rounds ?? [];
  const last = rounds.at(-1);
  const ids = [TOGETHER, ...learners];
  const metrics = (round: Round, id: string): Metrics | undefined =>
    (id === TOGETHER ? round.federated : round.alone[id])?.[model];

  const series: Series[] = ids.map((id) => ({ id, values: rounds.map((r) => metrics(r, id)?.[measure]) }));
  const points = !last ? [] : ids.flatMap((id) => {
    const result = metrics(last, id);
    const value = result?.[caught];
    return result && value !== undefined ? [{ id, caught: value, flagged: result.false_positive_rate }] : [];
  });

  const refused = rounds.filter((r) => Object.keys(r.rejected).length > 0);
  const latest = refused.at(-1);

  return (
    <section id="learning" aria-labelledby="learning-title">
      <h2 id="learning-title">Is learning <mark>together</mark> better than learning alone?</h2>
      <p className="lede">
        Every line is tested on the same examples, none of them used for training.
        {model === "activity" && " The activity data is simulated."}
      </p>

      {last && (
        <div className={`card guardrail${latest ? " alarm" : ""}`} role="status">
          <h3>Protection against bad updates</h3>
          {latest ? (
            <>
              <p>Updates were refused in {refused.length} of {rounds.length} rounds. In round {latest.number}:</p>
              <ul>
                {Object.entries(latest.rejected).map(([id, why]) => <li key={id}><strong>{computerName(id)}</strong>: {why}</li>)}
              </ul>
            </>
          ) : <p className="quiet">Every update so far passed the server's checks.</p>}
        </div>
      )}

      <div className="controls">
        <Choice name="model" legend="Model" options={MODELS} value={model} onChange={setModel} />
        <Choice name="measure" legend="Measure" options={measures} value={measure} onChange={setMeasure} />
      </div>

      <div className="charts">
        <figure className="card">
          <figcaption>
            <h3>{label}, round by round</h3>
            <p>{measure === "false_positive_rate" ? "Lower is better" : "Higher is better"}</p>
            <ul className="legend">
              {ids.map((id) => (
                <li key={id}><Key id={id} />{id === TOGETHER ? learnerName(id) : `${learnerName(id)} alone`}</li>
              ))}
            </ul>
          </figcaption>
          <RoundsChart series={series} totalRounds={run?.total_rounds ?? 25} label={label} />
        </figure>
        <figure className="card">
          <figcaption>
            <h3>{caughtLabel} against false alarms</h3>
            <p>Top left is best: more caught, fewer mistakes</p>
          </figcaption>
          <TradeoffChart points={points} label={caughtLabel} />
        </figure>
      </div>

      {last && (
        <details>
          <summary>Show the numbers</summary>
          <div className="tables">
            <div className="card table-scroll">
              <table>
                <caption>After round {last.number}</caption>
                <thead>
                  <tr>
                    <th scope="col">Who learned</th>
                    {measures.map(([id, name]) => <th key={id} scope="col">{name}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {ids.map((id) => (
                    <tr key={id}>
                      <th scope="row">{learnerName(id)}</th>
                      {measures.map(([m]) => <td key={m}>{percent(metrics(last, id)?.[m])}</td>)}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="card table-scroll tall" tabIndex={0} role="group" aria-label={`${label} for each round`}>
              <table>
                <caption>{label}, every round</caption>
                <thead>
                  <tr>
                    <th scope="col">Round</th>
                    {ids.map((id) => <th key={id} scope="col">{learnerName(id)}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {rounds.map((round) => (
                    <tr key={round.number}>
                      <th scope="row">{round.number}</th>
                      {ids.map((id) => <td key={id}>{percent(metrics(round, id)?.[measure])}</td>)}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </details>
      )}
    </section>
  );
}
