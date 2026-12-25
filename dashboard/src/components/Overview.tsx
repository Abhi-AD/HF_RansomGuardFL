import { useEffect, useState } from "react";
import { getAlertSummary, type Alert, type AlertSummary, type Machine, type Period } from "../api";
import { AttackTimeline } from "../charts/AttackTimeline";
import { computerName, learnerColor, placeName, SIGNS } from "../format";
import { ComputerName } from "./ComputerName";
import { Choice } from "./Choice";
import { StatusIcon } from "./FileCheck";

const PERIODS: [Period, string][] = [["15m", "15 minutes"], ["1h", "1 hour"], ["24h", "24 hours"]];
const ALERT_AT = 0.8; // the server's default alert threshold
const WATCH_AT = 0.5;

type Level = "off" | "safe" | "watch" | "danger";
const LEVELS: Record<Level, string> = { off: "Not protected", safe: "Safe", watch: "Keep an eye", danger: "Under attack" };

const level = ({ online, risk }: Machine): Level =>
  !online || risk === null ? "off" : risk >= ALERT_AT ? "danger" : risk >= WATCH_AT ? "watch" : "safe";

type Props = {
  machines: Machine[];
  alerts: Alert[];
  ready: boolean;
  act: (action: () => Promise<unknown>) => Promise<void>;
};

/** The whole situation on one screen, in plain words. */
export function Overview({ machines, alerts, ready }: Omit<Props, "act">) {
  const [period, setPeriod] = useState<Period>("15m");
  const [summary, setSummary] = useState<AlertSummary | null>(null);
  // Changes when an alert arrives or is marked as seen.
  const stamp = alerts.map((a) => `${a.id}${a.reviewed ? "s" : ""}`).join();

  useEffect(() => {
    let current = true;
    const load = () => getAlertSummary(period).then((next) => { if (current) setSummary(next); }, () => {});
    void load();
    const timer = window.setInterval(load, 15_000); // old alerts leave the period
    return () => { current = false; window.clearInterval(timer); };
  }, [period, stamp]);

  const ids = machines.map((m) => m.id);
  const protectedCount = machines.filter((m) => level(m) !== "off").length;
  const attacked = machines.filter((m) => level(m) === "danger");
  const status = !ready ? { tone: "off", title: "Not protected yet", text: "Train the shared model to start watching." }
    : attacked.length ? { tone: "danger", title: "Under attack", text: `${attacked.map((m) => computerName(m.id)).join(" and ")} looks attacked right now.` }
      : summary?.open ? { tone: "watch", title: "Needs a look", text: "Nothing is happening now, but some alerts have not been checked." }
        : { tone: "safe", title: "All clear", text: "Every computer is behaving normally." };

  return (
    <section id="overview" aria-labelledby="overview-title">
      <h2 id="overview-title">Security <mark>at a glance</mark></h2>
      <p className="lede">Is anything wrong, where is it, and what happened? Computer locations are examples for this demo.</p>
      <div className="controls">
        <Choice name="period" legend="Show attacks from the last" options={PERIODS} value={period} onChange={setPeriod} />
      </div>

      <dl className="stats">
        <div className={`card stat ${status.tone}`}>
          <dt>Right now</dt>
          <dd>{(status.tone === "danger" || status.tone === "safe") && <StatusIcon bad={status.tone === "danger"} />}{status.title}</dd>
          <dd className="note">{status.text}</dd>
        </div>
        <div className="card stat">
          <dt>Attacks detected</dt>
          <dd>{summary?.total ?? "–"}</dd>
          <dd className="note">{summary?.false_alarms ? `${summary.false_alarms} of them were false alarms.` : "In the period picked above."}</dd>
        </div>
        <div className="card stat">
          <dt>Waiting for you</dt>
          <dd>{summary?.open ?? "–"}</dd>
          <dd className="note">Alerts nobody has marked as seen.</dd>
        </div>
        <div className="card stat">
          <dt>Computers protected</dt>
          <dd>{protectedCount} of {machines.length}</dd>
          <dd className="note">Online and holding a trained model.</dd>
        </div>
      </dl>

      <div className="board">
        <figure className="card wide">
          <figcaption>
            <h3>When attacks happened</h3>
            <p>Each block is one attack. Taller means more attacks at that time.</p>
            <ul className="legend">
              {ids.map((id) => <li key={id}><i className="swatch" style={{ background: learnerColor(id) }} />{computerName(id)}</li>)}
            </ul>
          </figcaption>
          <AttackTimeline buckets={summary?.buckets ?? []} ids={ids} period={period} />
        </figure>

        <figure className="card narrow">
          <figcaption>
            <h3>Threat risk now</h3>
            <p>0 is calm. From 80 the system raises an alert.</p>
          </figcaption>
          <ul className="risks">
            {machines.map((machine) => {
              const tone = level(machine);
              const score = machine.online && machine.risk !== null ? Math.round(machine.risk * 100) : null;
              return (
                <li key={machine.id} className={tone}>
                  <p><ComputerName id={machine.id} /><span><strong>{score ?? "–"}</strong> {LEVELS[tone]}</span></p>
                  <span className="meter" role="meter" aria-label={`Risk for ${computerName(machine.id)}`}
                    aria-valuemin={0} aria-valuemax={100} aria-valuenow={score ?? 0}>
                    <i style={{ width: `${score ?? 0}%` }} /><b style={{ left: "80%" }} />
                  </span>
                </li>
              );
            })}
          </ul>
        </figure>

        <figure className="card wide">
          <figcaption>
            <h3>Where the attacks are</h3>
            <p>An example floor plan. A red room is being attacked right now.</p>
          </figcaption>
          <ul className="rooms">
            {machines.map((machine) => {
              const tone = level(machine);
              const count = summary?.by_client[machine.id] ?? 0;
              return (
                <li key={machine.id} className={tone}>
                  <span className="pin" aria-hidden="true" />
                  <p className="room">{placeName(machine.id)}</p>
                  <p className="quiet"><ComputerName id={machine.id} /></p>
                  <p className="count"><strong>{count}</strong> {count === 1 ? "attack" : "attacks"}</p>
                  <p className="tone">{LEVELS[tone]}</p>
                </li>
              );
            })}
          </ul>
        </figure>

        <figure className="card narrow">
          <figcaption>
            <h3>What the attackers did</h3>
            <p>Warning signs behind the alerts. One attack can show several.</p>
          </figcaption>
          <Signs signs={summary?.signs ?? []} />
        </figure>
      </div>

      <ol className="steps">
        <li><strong>1. Each computer watches itself.</strong> It counts file changes every 10 seconds. The files never leave it.</li>
        <li><strong>2. They learn together.</strong> Only what each model learned is shared and combined.</li>
        <li><strong>3. Two risky readings raise an alert.</strong> It shows where, how risky and why.</li>
      </ol>
    </section>
  );
}

function Signs({ signs }: { signs: AlertSummary["signs"] }) {
  if (signs.length === 0) {
    return <p className="quiet">Nothing yet. <a href="#/monitor">Simulate an attack</a> to see this fill in.</p>;
  }
  const most = signs[0]!.count;
  return (
    <ul className="targets">
      {signs.map(({ feature, count }) => (
        <li key={feature}>
          <p><span>{SIGNS[feature] ?? feature}</span><strong>{count}</strong></p>
          <i style={{ width: `${(count / most) * 100}%` }} />
        </li>
      ))}
    </ul>
  );
}
