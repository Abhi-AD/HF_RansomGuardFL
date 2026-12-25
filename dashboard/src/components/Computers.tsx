import { useState } from "react";
import { simulateAttack, type Machine } from "../api";
import { bytes, computerName, hasSeen } from "../format";

const ATTACKS = ["rename_burst", "in_place", "copy_delete"];

type Props = {
  machines: Machine[];
  ready: boolean;
  act: (action: () => Promise<unknown>) => Promise<void>;
};

export function Computers({ machines, ready, act }: Props) {
  const [busy, setBusy] = useState<string | null>(null);

  if (machines.length === 0) return <p className="hint">Waiting for the computers to connect.</p>;

  return (
    <ul className="computers">
      {machines.map((machine) => {
        const { id, online, risk, suspicious } = machine;
        const [tone, state] = !online ? ["off", "Offline"]
          : risk === null ? ["off", "Not protected yet"]
          : suspicious ? ["bad", "Attack-like activity"]
          : ["good", "Normal"];
        return (
          <li key={id} className={suspicious ? "alerting" : undefined}>
            <h3>{computerName(id)}</h3>
            <p className="hint">Has only seen {hasSeen(id)}</p>
            <p className={`state ${tone}`}>{state}</p>
            <p className="hint">{bytes(machine.raw_bytes)} of activity logs stay here</p>
            <button aria-label={`Simulate an attack on the ${computerName(id)}`}
              disabled={!ready || !online || busy === id} onClick={async () => {
              setBusy(id);
              const attack = ATTACKS[Math.floor(Math.random() * ATTACKS.length)]!;
              await act(() => simulateAttack(id, attack));
              setBusy(null);
            }}>
              Simulate an attack
            </button>
          </li>
        );
      })}
    </ul>
  );
}
