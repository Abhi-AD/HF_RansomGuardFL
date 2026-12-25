import type { CSSProperties, ReactNode } from "react";
import type { Machine, Progress } from "../api";
import { useWidth } from "../charts/useWidth";
import { bytes, computerName, hasSeen } from "../format";

type Props = { machines: Machine[]; progress: Progress | null };

/** The computers and the shared model they build, with updates moving between them. */
export function Network(props: Props) {
  // A new key restarts every part of the animation together when its speed changes.
  return <Diagram key={props.progress ? "training" : "idle"} {...props} />;
}

function Diagram({ machines, progress }: Props) {
  const cycle = progress ? 2.4 : 6; // seconds for one trip up and back
  return (
    <div className={progress ? "network training" : "network"} style={{ "--cycle": `${cycle}s` } as CSSProperties}>
      <div className="model">
        <svg viewBox="0 0 96 104" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinejoin="round" aria-hidden="true">
          <path className="ripple" d="M48 4 88 18v30c0 26-17 43-40 52C25 91 8 74 8 48V18z" />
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

      <Links machines={machines} progress={progress} cycle={cycle} />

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

      <p className="flow soft small">
        <span><i className="update" />What each computer learned goes up</span>
        <span><i className="model-dot" />A better shared model comes back</span>
      </p>
    </div>
  );
}

const HEIGHT = 64; // the same as .links in the stylesheet
const TRAIL = [4.5, 3, 2]; // the dot and the two that follow it

/** The wires, with updates running up them and the better model running back down. */
function Links({ machines, progress, cycle }: Props & { cycle: number }) {
  const [ref, width] = useWidth();
  return (
    <div className="links" ref={ref}>
      {width > 0 && machines.length > 0 && (
        <svg width={width} height={HEIGHT} aria-hidden="true">
          {machines.map((machine, i) => {
            const x = (width * (i + 0.5)) / machines.length;
            const wire = `M${x} ${HEIGHT}C${x} ${HEIGHT * 0.3} ${width / 2} ${HEIGHT * 0.7} ${width / 2} 0`;
            return (
              <g key={machine.id}>
                <path d={wire} className={progress?.responded.includes(machine.id) ? "sent" : undefined} />
                {machine.online && <>
                  <Packet wire={wire} cycle={cycle} kind="update" />
                  <Packet wire={wire} cycle={cycle} kind="model" />
                </>}
              </g>
            );
          })}
        </svg>
      )}
    </div>
  );
}

/** A dot with a short tail. An update climbs in the first half of the cycle, the model returns in the second. */
function Packet({ wire, cycle, kind }: { wire: string; cycle: number; kind: "update" | "model" }) {
  const up = kind === "update";
  return TRAIL.map((radius, i) => {
    const timing = { dur: `${cycle}s`, begin: `${i * cycle * 0.018}s`, repeatCount: "indefinite" };
    return (
      <circle key={radius} className={`packet ${kind}`} r={radius} opacity="0">
        <animateMotion {...timing} path={wire} calcMode="linear"
          keyPoints={up ? "0;1;1" : "1;1;0;0"} keyTimes={up ? "0;0.38;1" : "0;0.52;0.9;1"} />
        <animate {...timing} attributeName="opacity"
          values={up ? `0;${1 - i * 0.35};${1 - i * 0.35};0;0` : `0;0;${1 - i * 0.35};${1 - i * 0.35};0;0`}
          keyTimes={up ? "0;0.04;0.34;0.4;1" : "0;0.52;0.56;0.86;0.91;1"} />
      </circle>
    );
  });
}

const DEVICES: Record<string, ReactNode> = {
  office: (
    <>
      <rect x="12" y="10" width="96" height="64" rx="6" />
      <path d="M52 74v14M68 74v14M38 88h44" />
      <path className="screen" pathLength="1" d="M28 28h34M28 42h50M28 56h42" />
    </>
  ),
  developer: (
    <>
      <path d="M22 72V20a6 6 0 0 1 6-6h64a6 6 0 0 1 6 6v52" />
      <path d="M8 72h104l-5 12a6 6 0 0 1-6 4H19a6 6 0 0 1-6-4z" />
      <path className="screen" pathLength="1" d="M50 32 38 44l12 12M70 32l12 12-12 12" />
    </>
  ),
  file_server: (
    <>
      {[8, 36, 64].map((y) => (
        <g key={y}>
          <rect x="22" y={y} width="76" height="24" rx="5" />
          <path className="screen" pathLength="1" d={`M36 ${y + 12}h26M84 ${y + 12}h0.1`} />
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
