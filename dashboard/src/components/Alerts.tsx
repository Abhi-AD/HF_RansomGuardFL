import { reviewAlert, type Alert } from "../api";
import { computerName, reason } from "../format";

type Props = { alerts: Alert[]; act: (action: () => Promise<unknown>) => Promise<void> };

export function Alerts({ alerts, act }: Props) {
  if (alerts.length === 0) return null;
  return (
    <div className="alerts">
      <h3>Alerts</h3>
      <ul aria-live="polite">
        {alerts.slice(0, 5).map((alert) => (
          <li key={alert.id} className={alert.reviewed ? "reviewed" : undefined}>
            <div>
              <p><strong>{computerName(alert.client_id)}</strong> at {new Date(alert.created_at).toLocaleTimeString()}</p>
              <p className="hint">{alert.reasons.map(reason).join(". ")}</p>
              {!alert.simulated && <p className="hint">False alarm: no attack was running.</p>}
            </div>
            {alert.reviewed
              ? <span className="hint">Seen</span>
              : <button onClick={() => act(() => reviewAlert(alert.id))}>Mark as seen</button>}
          </li>
        ))}
      </ul>
    </div>
  );
}
