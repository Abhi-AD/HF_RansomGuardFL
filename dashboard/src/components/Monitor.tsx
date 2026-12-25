import { useState } from "react";
import { simulateAttack, type Alert, type Machine } from "../api";
import { RiskChart } from "../charts/RiskChart";
import { computerName } from "../format";
import type { RiskHistory } from "../useSnapshot";
import { Choice } from "./Choice";
import { ComputerName } from "./ComputerName";
import { StatusIcon } from "./FileCheck";
import { IncidentLog } from "./IncidentLog";

const ATTACKS = [
  ["rename_burst", "Encrypt and rename"],
  ["in_place", "Encrypt in place"],
  ["copy_delete", "Copy, then delete"],
] as const;

type Props = {
  machines: Machine[];
  history: RiskHistory;
  alerts: Alert[];
  ready: boolean;
  act: (action: () => Promise<unknown>) => Promise<void>;
};

export function Monitor({ machines, history, alerts, ready, act }: Props) {
  const [attack, setAttack] = useState<(typeof ATTACKS)[number][0]>("rename_burst");
  const [busy, setBusy] = useState<string | null>(null);

  return (
    <section id="monitor" aria-labelledby="monitor-title">
      <h2 id="monitor-title">Watch the computers <mark>live</mark></h2>
      <p className="lede">
        Each computer scores its own activity. Two high scores in a row raise an alert.
        The activity is made up, and no files are touched.
      </p>

      <div className="controls">
        <Choice name="attack" legend="Attack to simulate" options={ATTACKS} value={attack} onChange={setAttack} />
      </div>

      {!ready && <p className="quiet">Nothing is protected yet. <a href="#/">Train the shared model</a> first.</p>}
      {machines.length === 0 && <p className="quiet">Waiting for the computers to connect.</p>}
      <ul className="monitors">
        {machines.map(({ id, online, risk, suspicious }) => {
          const state = !online ? "Offline" : risk === null ? "Not protected yet"
            : suspicious ? "Attack-like activity" : "Normal";
          return (
            <li key={id} className={online && suspicious ? "card alarm" : "card"}>
              <div className="monitor-head">
                <h3><ComputerName id={id} /></h3>
                <p className={`state ${risk === null ? "off" : suspicious ? "bad" : "good"}`}>
                  {risk !== null && <StatusIcon bad={suspicious} />}{state}
                </p>
              </div>
              <RiskChart points={history[id] ?? []} name={computerName(id)} />
              <button aria-label={`Simulate an attack on the ${computerName(id)}`}
                disabled={!ready || !online || busy === id} onClick={async () => {
                  setBusy(id);
                  await act(() => simulateAttack(id, attack));
                  setBusy(null);
                }}>
                Simulate attack
              </button>
            </li>
          );
        })}
      </ul>

      <IncidentLog alerts={alerts} act={act} />
    </section>
  );
}
