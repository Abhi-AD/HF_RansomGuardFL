import { useState } from "react";
import { simulateAttack, type Alert, type Machine } from "../api";
import { RiskChart } from "../charts/RiskChart";
import { computerName, placeName } from "../format";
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

const ALERT_AT = 0.8; // the server's default alert threshold
const WATCH_AT = 0.5;
const LEVELS = { off: "Not protected yet", safe: "Safe", watch: "Keep an eye", danger: "Under attack" };

function level({ online, risk, suspicious }: Machine): keyof typeof LEVELS {
  if (!online || risk === null) return "off";
  if (suspicious || risk >= ALERT_AT) return "danger";
  return risk >= WATCH_AT ? "watch" : "safe";
}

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

  const attacked = machines.filter((m) => level(m) === "danger");
  const protectedCount = machines.filter((m) => level(m) !== "off").length;
  const status = !ready ? { tone: "off", title: "Not protected yet", text: "Train the shared model to start watching." }
    : attacked.length ? { tone: "danger", title: "Under attack", text: `${attacked.map((m) => computerName(m.id)).join(" and ")} looks attacked right now.` }
      : alerts.some((a) => !a.reviewed) ? { tone: "watch", title: "Needs a look", text: "Nothing is happening now, but some alerts below have not been checked." }
        : { tone: "safe", title: "All clear", text: "Every computer is behaving normally." };

  return (
    <section id="monitor" aria-labelledby="monitor-title">
      <h2 id="monitor-title">Watch the computers <mark>live</mark></h2>
      <p className="lede">
        Each computer scores its own activity. Two high scores in a row raise an alert.
        The activity is made up, and no files are touched.
      </p>

      <dl className="now">
        <div className={`card stat ${status.tone}`}>
          <dt>Right now</dt>
          <dd>{(status.tone === "danger" || status.tone === "safe") && <StatusIcon bad={status.tone === "danger"} />}{status.title}</dd>
          <dd className="note">{status.text} {protectedCount} of {machines.length} computers protected.</dd>
        </div>
      </dl>

      <div className="controls">
        <Choice name="attack" legend="Attack to simulate" options={ATTACKS} value={attack} onChange={setAttack} />
      </div>

      {!ready && <p className="quiet">Nothing is protected yet. <a href="#/">Train the shared model</a> first.</p>}
      {machines.length === 0 && <p className="quiet">Waiting for the computers to connect.</p>}
      <ul className="monitors">
        {machines.map((machine) => {
          const { id, online, risk } = machine;
          const tone = level(machine);
          const state = online ? LEVELS[tone] : "Offline";
          return (
            <li key={id} className={tone === "danger" ? "card alarm" : "card"}>
              <div className="monitor-head">
                <h3><ComputerName id={id} /></h3>
                <p className={`state ${tone === "off" ? "off" : tone === "danger" ? "bad" : "good"}`}>
                  {tone !== "off" && <StatusIcon bad={tone === "danger"} />}{state}
                </p>
              </div>
              <p className="quiet where">
                {placeName(id)} (example){tone !== "off" && risk !== null && ` · risk ${Math.round(risk * 100)} of 100`}
              </p>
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
