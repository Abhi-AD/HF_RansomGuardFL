import { useId, useState } from "react";
import { simulateAttack, type Machine } from "../api";
import { bytes, machineName, workload } from "../format";

const ATTACKS = {
  rename_burst: "Encrypt and rename",
  in_place: "Encrypt in place",
  copy_delete: "Copy, then delete",
};

type Props = {
  machine: Machine;
  trained: boolean;
  act: (action: () => Promise<unknown>) => Promise<void>;
};

export function MachineCard({ machine, trained, act }: Props) {
  const [attack, setAttack] = useState("rename_burst");
  const [busy, setBusy] = useState(false);
  const selectId = useId();
  const { risk, online, suspicious } = machine;
  const state = !online ? "Offline" : risk === null ? "Not protected yet" : suspicious ? "Suspicious activity" : "Normal activity";

  return (
    <article className={`machine${suspicious ? " suspicious" : ""}`}>
      <div className="machine-title">
        <h3>{machineName(machine.id)}</h3>
        <p>{workload(machine.profile)}</p>
      </div>

      <div className="risk">
        <p><strong>{state}</strong><span>{risk === null ? "" : `Risk ${Math.round(risk * 100)}%`}</span></p>
        <div className="meter" role="meter" aria-label={`${machineName(machine.id)} risk`}
          aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round((risk ?? 0) * 100)}>
          <div style={{ width: `${(risk ?? 0) * 100}%` }} />
        </div>
      </div>

      <dl>
        <div><dt>Raw logs kept here</dt><dd>{bytes(machine.raw_bytes)}</dd></div>
        <div><dt>Updates sent, last run</dt><dd>{bytes(machine.bytes_sent)}</dd></div>
      </dl>

      <form
        onSubmit={async (event) => {
          event.preventDefault();
          setBusy(true);
          await act(() => simulateAttack(machine.id, attack));
          setBusy(false);
        }}
      >
        <label htmlFor={selectId}>Simulated attack</label>
        <select id={selectId} value={attack} onChange={(event) => setAttack(event.target.value)}>
          {Object.entries(ATTACKS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
        <button disabled={!trained || !online || busy}
          title={trained ? undefined : "Train a model first"}>Simulate attack</button>
      </form>
    </article>
  );
}
