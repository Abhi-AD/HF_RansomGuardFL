import type { ReactNode } from "react";
import type { Machine, Progress } from "../api";
import { bytes, computerName, hasSeen } from "../format";

/** The computers and the shared model they build, with updates moving between them. */
export function Network({ machines, progress }: { machines: Machine[]; progress: Progress | null }) {
  return (
    <div className={progress ? "network training" : "network"}>
      <div className="model">
        <svg viewBox="0 0 96 104" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinejoin="round" aria-hidden="true">
          <path d="M48 4 88 18v30c0 26-17 43-40 52C25 91 8 74 8 48V18z" />
          <path d="m35 40 8 7M61 40l-8 7M48 60v9" />
          <circle cx="30" cy="36" r="6" /><circle cx="66" cy="36" r="6" /><circle cx="48" cy="75" r="6" />
          <circle cx="48" cy="52" r="7" fill="currentColor" />
        </svg>
        <p>Shared model</p>
        <p className="soft" role="status">
          {progress ? `Combining round ${progress.round}: ${progress.responded.length} of ${progress.participants.length} updates in`
            : "Only model updates travel here"}
        </p>
      </div>

      {machines.length > 0 && (
        <svg className="links" viewBox={`0 0 ${machines.length * 2} 10`} preserveAspectRatio="none" aria-hidden="true">
          {machines.map((machine, i) => (
            <path key={machine.id} d={`M${i * 2 + 1} 10C${i * 2 + 1} 3 ${machines.length} 7 ${machines.length} 0`}
              className={progress?.responded.includes(machine.id) ? "sent" : undefined} />
          ))}
        </svg>
      )}

      <ul>
        {machines.map((machine) => (
          <li key={machine.id} className={machine.online ? undefined : "offline"}>
            <Device profile={machine.profile} />
            <p>{computerName(machine.id)}</p>
            <p className="soft">
              {machine.online ? `Has only seen ${hasSeen(machine.id)}` : "Offline"}
            </p>
            <p className="soft small">
              Keeps {machine.files.toLocaleString()} files private
              {machine.bytes_sent > 0 && `, sent ${bytes(machine.bytes_sent)} of updates`}
            </p>
          </li>
        ))}
      </ul>
    </div>
  );
}

const DEVICES: Record<string, ReactNode> = {
  office: (
    <>
      <rect x="12" y="10" width="96" height="64" rx="6" />
      <path d="M52 74v14M68 74v14M38 88h44" />
      <path className="screen" d="M28 28h34M28 42h50M28 56h42" />
    </>
  ),
  developer: (
    <>
      <path d="M22 72V20a6 6 0 0 1 6-6h64a6 6 0 0 1 6 6v52" />
      <path d="M8 72h104l-5 12a6 6 0 0 1-6 4H19a6 6 0 0 1-6-4z" />
      <path className="screen" d="M50 32 38 44l12 12M70 32l12 12-12 12" />
    </>
  ),
  file_server: (
    <>
      {[8, 36, 64].map((y) => (
        <g key={y}>
          <rect x="22" y={y} width="76" height="24" rx="5" />
          <path className="screen" d={`M36 ${y + 12}h26M84 ${y + 12}h0.1`} />
        </g>
      ))}
    </>
  ),
};

function Device({ profile }: { profile: string }) {
  return (
    <svg className="device" viewBox="0 0 120 96" fill="none" stroke="currentColor" strokeWidth="2.5"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {DEVICES[profile] ?? DEVICES.office}
    </svg>
  );
}
