import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { Metrics, Run } from "../api";
import { machineName, percent } from "../format";

// The shared model gets the only strong color. The others differ by dash pattern.
const DASHES = ["7 4", "2 4", "12 4 2 4"];

export function Results({ run }: { run: Run | null }) {
  const last = run?.rounds.at(-1);
  if (!run || !last) {
    return (
      <section className="panel" aria-labelledby="results">
        <h2 id="results">Shared model compared with learning alone</h2>
        <p className="empty">Results appear here after the first training round.</p>
      </section>
    );
  }

  const machines = [...new Set(run.rounds.flatMap((round) => Object.keys(round.alone)))].sort();
  const data = run.rounds.map((round) => ({
    round: round.number,
    shared: round.federated.f1,
    ...Object.fromEntries(Object.entries(round.alone).map(([id, metrics]) => [id, metrics.f1])),
  }));
  const rejected = run.rounds.flatMap((round) =>
    Object.entries(round.rejected).map(([id, why]) => `Round ${round.number}, ${machineName(id)}: ${why}`));

  return (
    <section className="panel" aria-labelledby="results">
      <h2 id="results">Shared model compared with learning alone</h2>
      <p className="note">
        F1-score by training round, on the same test data. Higher is better. It combines how many
        attacks were caught with how many alerts were right.
      </p>
      <div className="chart">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 8, right: 16, bottom: 4, left: -8 }}>
            <CartesianGrid vertical={false} stroke="#E1DDEC" />
            <XAxis dataKey="round" tickLine={false} stroke="#6A6080" type="number"
              domain={[1, Math.max(run.total_rounds, 2)]} allowDecimals={false} tickCount={8} />
            <YAxis domain={[0, 1]} ticks={[0, 0.25, 0.5, 0.75, 1]} tickLine={false} axisLine={false}
              stroke="#6A6080" tickFormatter={(value: number) => `${value * 100}%`} />
            <Tooltip formatter={(value) => percent(Number(value))} labelFormatter={(label) => `Round ${label}`} />
            <Legend iconType="plainline" formatter={(text) => <span className="legend">{text}</span>} />
            {machines.map((id, index) => (
              <Line key={id} dataKey={id} name={`${machineName(id)} alone`} stroke="#7B708F" strokeWidth={2}
                strokeDasharray={DASHES[index % DASHES.length]} dot={data.length === 1} isAnimationActive={false} />
            ))}
            <Line dataKey="shared" name="Shared model" stroke="#2450C8" strokeWidth={3.5}
              dot={data.length === 1} isAnimationActive={false} />
          </LineChart>
        </ResponsiveContainer>
      </div>

      <div className="table-scroll">
        <table>
          <caption>After round {last.number}</caption>
          <thead>
            <tr><th scope="col">Model</th><th scope="col">Attacks caught</th><th scope="col">Alerts that were right</th>
              <th scope="col">False alarms</th><th scope="col">F1-score</th></tr>
          </thead>
          <tbody>
            <Row name="Shared model" metrics={last.federated} highlight />
            {machines.map((id) => last.alone[id] && (
              <Row key={id} name={`${machineName(id)} alone`} metrics={last.alone[id]} />
            ))}
          </tbody>
        </table>
      </div>
      {rejected.length > 0 && (
        <details>
          <summary>{rejected.length} rejected {rejected.length === 1 ? "update" : "updates"}</summary>
          <ul>{rejected.map((text) => <li key={text}>{text}</li>)}</ul>
        </details>
      )}
    </section>
  );
}

function Row({ name, metrics, highlight }: { name: string; metrics: Metrics; highlight?: boolean }) {
  return (
    <tr className={highlight ? "highlight" : undefined}>
      <th scope="row">{name}</th>
      <td>{percent(metrics.recall)}</td>
      <td>{percent(metrics.precision)}</td>
      <td>{percent(metrics.false_positive_rate)}</td>
      <td>{percent(metrics.f1)}</td>
    </tr>
  );
}
