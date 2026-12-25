import { reviewAlert, type Alert } from "../api";
import { computerName, reason } from "../format";

type Props = { alerts: Alert[]; act: (action: () => Promise<unknown>) => Promise<void> };

export function Alerts({ alerts, act }: Props) {
  if (alerts.length === 0) return null;
  return (
    <div className="card alerts">
      <h3>Latest alerts</h3>
      <ul aria-live="polite">
        {alerts.slice(0, 5).map((alert) => (
          <li key={alert.id}>
            <div>
              <p><strong>{computerName(alert.client_id)}</strong></p>
              <p className="quiet">{new Date(alert.created_at).toLocaleTimeString()}, risk {Math.round(alert.risk * 100)}</p>
            </div>
            <div>
              <p>{alert.reasons.map(reason).join(". ")}</p>
              {!alert.simulated && <p className="quiet">False alarm: no attack was running.</p>}
            </div>
            {alert.reviewed
              ? <span className="quiet">Seen</span>
              : <button onClick={() => act(() => reviewAlert(alert.id))}>Mark as seen</button>}
          </li>
        ))}
      </ul>
    </div>
  );
}
