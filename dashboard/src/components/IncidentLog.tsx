import { useState } from "react";
import { reviewAlert, type Alert } from "../api";
import { computerName, placeName, reason } from "../format";
import { usePages } from "../usePages";
import { ComputerName } from "./ComputerName";
import { Pagination } from "./Pagination";
import { SearchBox } from "./SearchBox";

type Props = { alerts: Alert[]; act: (action: () => Promise<unknown>) => Promise<void> };

/** The words in an alert's row, to search in. */
const words = (alert: Alert) => [
  new Date(alert.created_at).toLocaleTimeString(), placeName(alert.client_id), computerName(alert.client_id),
  ...alert.reasons.map(reason), alert.reviewed ? "seen" : "new", alert.simulated ? "" : "false alarm",
].join("\n").toLowerCase();

/** Every alert, newest first, next to the buttons that cause them. */
export function IncidentLog({ alerts, act }: Props) {
  const [search, setSearch] = useState("");
  const found = alerts.filter((alert) => words(alert).includes(search.toLowerCase()));
  const { shown, page, pages, setPage } = usePages(found, 5);
  return (
    <div className="card incidents" id="alerts">
      <h3>Incident log</h3>
      <p className="quiet">The newest alerts first.</p>
      {alerts.length > 0 && (
        <div className="controls">
          <SearchBox label="Search the alerts" placeholder="Computer, place or warning sign" value={search}
            onSearch={(text) => { setSearch(text); setPage(1); }} />
        </div>
      )}
      {alerts.length === 0 ? <p className="quiet">No alerts so far.</p>
        : found.length === 0 ? <p className="quiet" role="status">No alerts match “{search}”.</p> : (
        <table>
          <thead>
            <tr><th scope="col">Time</th><th scope="col">Where</th><th scope="col">Risk</th><th scope="col">What happened</th><th scope="col">Status</th></tr>
          </thead>
          <tbody>
            {shown.map((alert) => (
              <tr key={alert.id}>
                <td data-label="Time">{new Date(alert.created_at).toLocaleTimeString()}</td>
                <td data-label="Where">{placeName(alert.client_id)}<span className="quiet"><ComputerName id={alert.client_id} /></span></td>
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
      {found.length > 0 && <Pagination unit="alerts" page={page} pages={pages} total={found.length} onPage={setPage} />}
    </div>
  );
}
