import { useEffect, useState } from "react";
import { reviewAlert, type Alert } from "../api";
import { computerName, reason } from "../format";
import { StatusIcon } from "./FileCheck";

type Props = { alerts: Alert[]; act: (action: () => Promise<unknown>) => Promise<void> };

/**
 * Pops up when a computer raises an alert, and stays until someone deals with it.
 * Alerts from before the page was opened only appear in the list. Render this once
 * the first alerts have loaded, so it knows which ones those are.
 */
export function AttackPopup({ alerts, act }: Props) {
  const newestId = Math.max(0, ...alerts.map((alert) => alert.id));
  const [handled, setHandled] = useState(newestId);
  const waiting = alerts.filter((alert) => alert.id > handled && !alert.reviewed);
  const alert = waiting[0]; // the newest comes first
  const open = alert !== undefined;
  const close = () => setHandled(newestId);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") close(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, newestId]);

  // The live region is always present, because screen readers only announce changes inside one.
  return (
    <div className="popup-area" role="alert">
      {alert && (
        <div className="popup" key={alert.id}>
          <div className="popup-head">
            <span className="popup-icon"><StatusIcon bad /></span>
            <div>
              <h2>Attack detected</h2>
              <p>{computerName(alert.client_id)}, {new Date(alert.created_at).toLocaleTimeString()}</p>
            </div>
            <button className="close" aria-label="Close this alert" onClick={close}>
              <svg viewBox="0 0 16 16" aria-hidden="true"><path d="m3 3 10 10M13 3 3 13" /></svg>
            </button>
          </div>
          <div className="popup-risk">
            <p><span>Risk score</span><strong>{Math.round(alert.risk * 100)} of 100</strong></p>
            <span className="popup-meter"><i style={{ width: `${alert.risk * 100}%` }} /></span>
          </div>
          <ul>{alert.reasons.map((item) => <li key={item.feature}>{reason(item)}</li>)}</ul>
          <p className="quiet">
            {alert.simulated ? "This is a simulated attack. No files were touched." : "False alarm: no attack was running."}
            {waiting.length > 1 && ` ${waiting.length - 1} more ${waiting.length === 2 ? "alert is" : "alerts are"} waiting.`}
          </p>
          <div className="popup-actions">
            <button className="solid" onClick={() => act(() => reviewAlert(alert.id))}>Mark as seen</button>
            <a className="button" href="#/alerts" onClick={() => {
              close();
              document.getElementById("alerts")?.scrollIntoView(); // when already on that page
            }}>See all alerts</a>
          </div>
        </div>
      )}
    </div>
  );
}
