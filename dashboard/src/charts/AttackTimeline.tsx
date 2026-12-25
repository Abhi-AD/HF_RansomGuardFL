import { useState } from "react";
import type { AlertSummary, Period } from "../api";
import { computerName, learnerColor } from "../format";
import { useWidth } from "./useWidth";

const HEIGHT = 240;
const EDGE = { top: 10, right: 24, bottom: 28, left: 32 };

const clock = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

type Props = { buckets: AlertSummary["buckets"]; ids: string[]; period: Period };

/** Attacks in each slice of time, one colour for each computer. */
export function AttackTimeline({ buckets, ids, period }: Props) {
  const [ref, width] = useWidth();
  const [active, setActive] = useState<number | null>(null);

  const totals = buckets.map((b) => ids.reduce((sum, id) => sum + (b.counts[id] ?? 0), 0));
  const top = Math.max(4, Math.ceil(Math.max(0, ...totals) / 4) * 4);
  const plotWidth = Math.max(0, width - EDGE.left - EDGE.right);
  const base = HEIGHT - EDGE.bottom;
  const slot = plotWidth / Math.max(1, buckets.length);
  const bar = Math.min(32, slot * 0.65);
  const y = (value: number) => EDGE.top + (1 - value / top) * (base - EDGE.top);
  const every = Math.max(1, Math.ceil(64 / Math.max(1, slot)));
  const shown = active === null ? undefined : buckets[active];

  return (
    <div className="plot" ref={ref} style={{ height: HEIGHT }}>
      {width > 0 && (
        <svg width={width} height={HEIGHT} role="group" aria-label={`Attacks over the last ${period}`}>
          {[0, 1, 2, 3, 4].map((i) => {
            const value = (top / 4) * i;
            return (
              <g key={i}>
                <line className={i ? "grid" : "axis"} x1={EDGE.left} x2={width - EDGE.right} y1={y(value)} y2={y(value)} />
                <text className="tick" x={EDGE.left - 8} y={y(value)} dy="0.35em" textAnchor="end">{value}</text>
              </g>
            );
          })}
          {buckets.map((bucket, i) => {
            const x = EDGE.left + slot * i + (slot - bar) / 2;
            let below = 0;
            return (
              <g key={bucket.start} className="column" tabIndex={totals[i] ? 0 : -1} role="img"
                aria-label={`${clock(bucket.start)}: ${totals[i]} attacks`}
                onPointerEnter={() => setActive(i)} onPointerLeave={() => setActive(null)}
                onFocus={() => setActive(i)} onBlur={() => setActive(null)}>
                <rect x={EDGE.left + slot * i} y={EDGE.top} width={slot} height={base - EDGE.top} fill="transparent" />
                {ids.map((id) => {
                  const count = bucket.counts[id] ?? 0;
                  if (!count) return null;
                  const from = y(below);
                  below += count;
                  return <rect key={id} x={x} width={bar} y={y(below)} height={Math.max(1, from - y(below) - 2)}
                    rx="2" style={{ fill: learnerColor(id) }} />;
                })}
                {(buckets.length - 1 - i) % every === 0 && (
                  <text className="tick" x={x + bar / 2} y={base + 18} textAnchor="middle">{clock(bucket.start)}</text>
                )}
              </g>
            );
          })}
        </svg>
      )}
      {totals.every((t) => t === 0) && <p className="plot-empty">No attacks in this period.</p>}
      {shown && (
        <div className="tooltip" role="status" style={{ top: 8, ...(active! > buckets.length / 2 ? { left: EDGE.left } : { right: EDGE.right }) }}>
          <p>From {clock(shown.start)}</p>
          {ids.map((id) => <p key={id}><strong>{shown.counts[id] ?? 0}</strong> {computerName(id)}</p>)}
        </div>
      )}
    </div>
  );
}
