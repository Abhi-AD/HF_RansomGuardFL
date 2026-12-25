import type { ReactNode } from "react";
import type { Machine, Progress } from "../api";
import { bytes, computerName, hasSeen, learnerColor } from "../format";

/** The computers and the shared model they build, with updates moving between them. */
export function Network({ machines, progress }: { machines: Machine[]; progress: Progress | null }) {
  return (
    <div className={progress ? "network training" : "network"}>
      <div className="model">
        <svg viewBox="0 0 96 104" aria-hidden="true">
          <path d="M48 4 88 18v30c0 26-17 43-40 52C25 91 8 74 8 48V18z" fill="#fff" />
          <path d="M48 4 88 18v30c0 26-17 43-40 52z" fill="#dbe4ff" />
          <g stroke="#2a55d9" strokeWidth="3" fill="#fff">
            <path d="M30 36 48 52M66 36 48 52M48 52v22" fill="none" />
            <circle cx="30" cy="36" r="7" /><circle cx="66" cy="36" r="7" /><circle cx="48" cy="75" r="7" />
            <circle cx="48" cy="53" r="9" fill="#2a55d9" />
          </g>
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
            <Device profile={machine.profile} color={learnerColor(machine.id)} />
            <p>{computerName(machine.id)}</p>
            <p className="soft">
              {machine.online ? `Has only seen ${hasSeen(machine.id)}` : "Offline"}
            </p>
            <p className="soft">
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
      <path d="M50 74h20l4 14H46z" fill="#a9bbf2" />
      <rect x="36" y="86" width="48" height="6" rx="3" fill="#dbe4ff" />
      <rect x="10" y="10" width="100" height="66" rx="7" fill="#fff" />
      <rect x="17" y="17" width="86" height="52" rx="3" fill="currentColor" />
      <path d="M27 29h34M27 39h50M27 49h42" stroke="#fff" strokeWidth="4" strokeLinecap="round" />
    </>
  ),
  developer: (
    <>
      <rect x="22" y="16" width="76" height="56" rx="6" fill="#fff" />
      <rect x="28" y="22" width="64" height="44" rx="2" fill="currentColor" />
      <path d="M50 35 41 44l9 9M70 35l9 9-9 9" fill="none" stroke="#fff" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M8 74h104l-5 13a6 6 0 0 1-6 4H19a6 6 0 0 1-6-4z" fill="#dbe4ff" />
      <path d="M48 74h24v3a3 3 0 0 1-3 3H51a3 3 0 0 1-3-3z" fill="#a9bbf2" />
    </>
  ),
  file_server: (
    <>
      <path d="M86 6h8a6 6 0 0 1 6 6v74a6 6 0 0 1-6 6h-8z" fill="#a9bbf2" />
      <rect x="24" y="6" width="66" height="86" rx="6" fill="#fff" />
      {[14, 39, 64].map((y) => (
        <g key={y}>
          <rect x="31" y={y} width="52" height="20" rx="3" fill="currentColor" />
          <path d={`M39 ${y + 10}h20`} stroke="#fff" strokeWidth="4" strokeLinecap="round" />
          <circle cx="75" cy={y + 10} r="3" fill="#fff" />
        </g>
      ))}
    </>
  ),
};

function Device({ profile, color }: { profile: string; color: string }) {
  return (
    <svg className="device" viewBox="0 0 120 96" aria-hidden="true" style={{ color }}>
      {DEVICES[profile] ?? DEVICES.office}
    </svg>
  );
}
