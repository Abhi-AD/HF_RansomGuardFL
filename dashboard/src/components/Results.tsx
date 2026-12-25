import type { Metrics, Round } from "../api";
import { computerName, percent } from "../format";

/** The latest scores in plain words, with the sharing-versus-alone proof. */
export function Results({ round }: { round: Round }) {
  const shared = round.federated.files;
  const computers = Object.keys(round.alone).sort();

  return (
    <>
      <div className="scores">
        <p><strong>{percent(shared.ransomware_recall)}</strong>of ransomware files caught</p>
        <p><strong>{percent(shared.recall)}</strong>of all harmful files caught</p>
        <p><strong>{percent(shared.false_positive_rate)}</strong>of safe files wrongly flagged</p>
      </div>

      <details>
        <summary>Is learning together better than learning alone?</summary>
        <p className="hint">Every row is tested on the same files, none of them used for training.</p>
        <Table title="Checking a file" rows={[
          ["All computers together", shared],
          ...computers.map((id): [string, Metrics] => [`${computerName(id)} alone`, round.alone[id]!.files]),
        ]} ransomware />
        <Table title="Watching activity (simulated data)" rows={[
          ["All computers together", round.federated.activity],
          ...computers.map((id): [string, Metrics] => [`${computerName(id)} alone`, round.alone[id]!.activity]),
        ]} />
      </details>
    </>
  );
}

function Table({ title, rows, ransomware }: { title: string; rows: [string, Metrics][]; ransomware?: boolean }) {
  return (
    <div className="table-scroll">
      <table>
        <caption>{title}</caption>
        <thead>
          <tr>
            <th scope="col">Who learned</th>
            {ransomware && <th scope="col">Ransomware caught</th>}
            <th scope="col">Attacks caught</th>
            <th scope="col">Safe wrongly flagged</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(([name, metrics]) => (
            <tr key={name}>
              <th scope="row">{name}</th>
              {ransomware && <td>{percent(metrics.ransomware_recall)}</td>}
              <td>{percent(metrics.recall)}</td>
              <td>{percent(metrics.false_positive_rate)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
