import { reviewAlert, type Alert } from "../api";
import { machineName, reason } from "../format";

type Props = { alerts: Alert[]; act: (action: () => Promise<unknown>) => Promise<void> };

export function Alerts({ alerts, act }: Props) {
  const open = alerts.filter((alert) => !alert.reviewed).length;
  return (
    <section className="panel" aria-labelledby="alerts">
      <h2 id="alerts">Alerts{open > 0 && <span className="count">{open} to review</span>}</h2>
      {alerts.length === 0 && (
        <p className="empty">No alerts. Train a model, then simulate an attack on any machine.</p>
      )}
      <ul className="alerts" aria-live="polite">
        {alerts.map((alert) => (
          <li key={alert.id} className={alert.reviewed ? "reviewed" : undefined}>
            <div className="alert-title">
              <strong>{machineName(alert.client_id)}, risk {Math.round(alert.risk * 100)}%</strong>
              <time dateTime={alert.created_at}>{new Date(alert.created_at).toLocaleTimeString()}</time>
            </div>
            <ul>{alert.reasons.map((item) => <li key={item.feature}>{reason(item)}</li>)}</ul>
            <div className="alert-foot">
              <span>{alert.simulated ? "Caught a simulated attack" : "False alarm: no attack was running"}</span>
              {alert.reviewed
                ? <span>Reviewed</span>
                : <button onClick={() => act(() => reviewAlert(alert.id))}>Mark as reviewed</button>}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
