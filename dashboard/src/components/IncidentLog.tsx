import { useState } from "react";
import { reviewAlert, type Alert } from "../api";
import { computerName, placeName, reason } from "../format";

type Props = { alerts: Alert[]; act: (action: () => Promise<unknown>) => Promise<void> };

/** Every alert, newest first, next to the buttons that cause them. */
export function IncidentLog({ alerts, act }: Props) {
  const [all, setAll] = useState(false);
  return (
    <div className="card incidents" id="alerts">
      <h3>Incident log</h3>
      <p className="quiet">The newest alerts first.</p>
      {alerts.length === 0 ? <p className="quiet">No alerts so far.</p> : (
        <table>
          <thead>
            <tr><th scope="col">Time</th><th scope="col">Where</th><th scope="col">Risk</th><th scope="col">What happened</th><th scope="col">Status</th></tr>
          </thead>
          <tbody>
            {alerts.slice(0, all ? alerts.length : 5).map((alert) => (
              <tr key={alert.id}>
                <td data-label="Time">{new Date(alert.created_at).toLocaleTimeString()}</td>
                <td data-label="Where">{placeName(alert.client_id)}<span className="quiet">{computerName(alert.client_id)}</span></td>
                <td data-label="Risk">{Math.round(alert.risk * 100)}</td>
                <td data-label="What happened">
                  {alert.reasons.map(reason).join(". ")}
                  {!alert.simulated && <span className="quiet">False alarm: no attack was running.</span>}
                </td>
                <td data-label="Status">
                  {alert.reviewed ? <span className="chip">Seen</span>
                    : <button onClick={() => act(() => reviewAlert(alert.id))}>Mark as seen</button>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {alerts.length > 5 && <button className="more" onClick={() => setAll(!all)}>{all ? "Show fewer" : `Show all ${alerts.length}`}</button>}
    </div>
  );
}
