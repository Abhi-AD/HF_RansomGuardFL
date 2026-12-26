import { useEffect, useState } from "react";
import { getAlertSummary, type Alert, type AlertSummary, type Machine, type Period } from "../api";
import { AttackTimeline } from "../charts/AttackTimeline";
import { computerName, learnerColor, placeName, SIGNS } from "../format";
import { Choice } from "./Choice";
import { ComputerName } from "./ComputerName";

const PERIODS: [Period, string][] = [["15m", "15 minutes"], ["1h", "1 hour"], ["24h", "24 hours"]];

/** Past attacks, summed up. What is happening now is on the live monitor. */
export function AttackHistory({ machines, alerts }: { machines: Machine[]; alerts: Alert[] }) {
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
  const count = (id: string) => summary?.by_client[id] ?? 0;
  const most = Math.max(0, ...ids.map(count));
  const targets = ids.filter((id) => most > 0 && count(id) === most);
  const target = targets.length === 1 ? computerName(targets[0]!) : targets.length ? "A tie" : "None";

  return (
    <section id="history" aria-labelledby="history-title">
      <h2 id="history-title">Attack <mark>history</mark></h2>
      <p className="lede">
        What happened, where and how often. To see what is happening now,
        open the <a href="#/monitor">live monitor</a>.
      </p>
      <div className="controls">
        <Choice name="period" legend="Show attacks from the last" options={PERIODS} value={period} onChange={setPeriod} />
      </div>

      <dl className="stats">
        <div className="card stat">
          <dt>Attacks detected</dt>
          <dd>{summary?.total ?? "–"}</dd>
          <dd className="note">{summary?.false_alarms ? `${summary.false_alarms} of them were false alarms.` : "In the period picked above."}</dd>
        </div>
        <div className="card stat">
          <dt>Not yet checked</dt>
          <dd>{summary?.open ?? "–"}</dd>
          <dd className="note"><a href="#/alerts">Read each alert in the incident log</a></dd>
        </div>
        <div className="card stat">
          <dt>Most targeted</dt>
          <dd>{summary ? target : "–"}</dd>
          <dd className="note">{most > 0 ? `${most} ${most === 1 ? "attack" : "attacks"}.` : "No attacks in this period."}</dd>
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
            <h3>What the attackers did</h3>
            <p>Warning signs behind the alerts. One attack can show several.</p>
          </figcaption>
          <Signs signs={summary?.signs ?? []} />
        </figure>

        <figure className="card full">
          <figcaption>
            <h3>Where the attacks were</h3>
            <p>An example floor plan. The locations are not real.</p>
          </figcaption>
          <ul className="rooms">
            {ids.map((id) => (
              <li key={id} className={count(id) ? "hit" : undefined}>
                <span className="pin" aria-hidden="true" />
                <p className="room">{placeName(id)}</p>
                <p className="quiet"><ComputerName id={id} /></p>
                <p className="count"><strong>{count(id)}</strong> {count(id) === 1 ? "attack" : "attacks"}</p>
              </li>
            ))}
          </ul>
        </figure>
      </div>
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
