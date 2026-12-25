import { useCallback, useEffect, useState } from "react";
import { getSnapshot, type Snapshot } from "./api";

const POLL_MS = 1000;
export const HISTORY_MS = 90_000;

export type RiskPoint = { time: number; risk: number };
export type RiskHistory = Record<string, RiskPoint[]>;

function extend(history: RiskHistory, snapshot: Snapshot, time: number): RiskHistory {
  const next: RiskHistory = {};
  for (const { id, risk } of snapshot.machines) {
    const recent = (history[id] ?? []).filter((point) => time - point.time <= HISTORY_MS);
    next[id] = risk === null ? recent : [...recent, { time, risk }];
  }
  return next;
}

/**
 * Polls the server. Keeps the last good data on screen if the server stops answering.
 * The server only knows each computer's current risk, so the recent past is collected here.
 */
export function useSnapshot() {
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [history, setHistory] = useState<RiskHistory>({});
  const [connected, setConnected] = useState(true);

  const refresh = useCallback(async () => {
    try {
      const latest = await getSnapshot();
      const time = Date.now();
      setSnapshot(latest);
      setHistory((previous) => extend(previous, latest, time));
      setConnected(true);
    } catch {
      setConnected(false);
    }
  }, []);

  useEffect(() => {
    let timer: number;
    let stopped = false;
    const poll = async () => {
      await refresh();
      if (!stopped) timer = window.setTimeout(poll, POLL_MS);
    };
    void poll();
    return () => {
      stopped = true;
      window.clearTimeout(timer);
    };
  }, [refresh]);

  return { snapshot, history, connected, refresh };
}
