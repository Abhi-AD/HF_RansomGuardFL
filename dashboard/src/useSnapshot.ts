import { useCallback, useEffect, useState } from "react";
import { getSnapshot, type Snapshot } from "./api";

const POLL_MS = 1000;

/** Polls the server. Keeps the last good data on screen if the server stops answering. */
export function useSnapshot() {
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [connected, setConnected] = useState(true);

  const refresh = useCallback(async () => {
    try {
      setSnapshot(await getSnapshot());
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

  return { snapshot, connected, refresh };
}
