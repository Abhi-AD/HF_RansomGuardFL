import { useState } from "react";
import type { TargetRange } from "../api";
import { compact, targetColor } from "../format";
import { useWidth } from "./useWidth";

const ROW = 48;
const EDGE = { top: 8, right: 16, bottom: 44, left: 92 };

/** Counts run from 0 to billions, so the axis grows by powers of ten. */
const scaled = (value: number) => Math.log10(1 + Math.max(0, value));

/** For each target: the median, the middle half and the middle 80% of one feature. */
export function RangeChart({ groups, label }: { groups: TargetRange[]; label: string }) {
  const [ref, width] = useWidth();
  const [active, setActive] = useState<string | null>(null);

  const largest = Math.max(1, ...groups.flatMap((g) => g.percentiles ?? []));
  const powers = Math.ceil(Math.log10(largest + 1));
  const plotWidth = Math.max(0, width - EDGE.left - EDGE.right);
  const height = EDGE.top + groups.length * ROW + EDGE.bottom;
  const base = height - EDGE.bottom;
  const x = (value: number) => EDGE.left + (scaled(value) / scaled(10 ** powers)) * plotWidth;
  const step = Math.ceil(powers / Math.max(2, Math.floor(plotWidth / 70)));
  const ticks = [0, ...Array.from({ length: powers }, (_, i) => i + 1).filter((p) => p % step === 0).map((p) => 10 ** p)];
  const row = groups.findIndex((g) => g.target === active);
  const shown = groups[row]?.percentiles;

  return (
    <div className="plot" ref={ref} style={{ height }}>
      {width > 0 && (
        <svg width={width} height={height} role="group" aria-label={`${label} for each target`}>
          {ticks.map((tick) => (
            <g key={tick}>
              <line className={tick === 0 ? "axis" : "grid"} x1={x(tick)} x2={x(tick)} y1={EDGE.top} y2={base} />
              <text className="tick" x={x(tick)} y={base + 18} textAnchor="middle">{compact(tick)}</text>
            </g>
          ))}
          <text className="tick" x={EDGE.left + plotWidth / 2} y={height - 4} textAnchor="middle">{plotWidth < 280 ? "Value in each file" : "Value in each file, growing by powers of ten"}</text>
          {groups.map(({ target, percentiles }, i) => {
            const y = EDGE.top + (i + 0.5) * ROW;
            const [low, q1, median, q3, high] = percentiles ?? [];
            const text = median === undefined ? "no values" : `median ${compact(median)}, middle half ${compact(q1!)} to ${compact(q3!)}`;
            return (
              <g key={target} className="point" tabIndex={0} role="img" aria-label={`${target}: ${text}`}
                style={{ color: targetColor(target) }}
                onPointerEnter={() => setActive(target)} onPointerLeave={() => setActive(null)}
                onFocus={() => setActive(target)} onBlur={() => setActive(null)}>
                <rect width={width} y={y - ROW / 2} height={ROW} fill="transparent" />
                <text className="name" x={0} y={y} dy="0.35em">{target}</text>
                {median !== undefined && (
                  <>
                    <line className="reach" x1={x(low!)} x2={x(high!)} y1={y} y2={y} />
                    <rect className="half" x={x(q1!) - 1} width={x(q3!) - x(q1!) + 2} y={y - 8} height="16" rx="4" />
                    <circle className="dot" cx={x(median)} cy={y} r="6" />
                  </>
                )}
              </g>
            );
          })}
        </svg>
      )}
      {shown && (
        <div className="tooltip" role="status" style={{
          right: EDGE.right, ...(row < groups.length / 2 ? { top: EDGE.top + (row + 1) * ROW } : { bottom: height - EDGE.top - row * ROW }),
        }}>
          <p>{active}</p>
          <p><strong>{compact(shown[2]!)}</strong> in the middle file</p>
          <p><strong>{compact(shown[1]!)} to {compact(shown[3]!)}</strong> in the middle half</p>
          <p><strong>{compact(shown[0]!)} to {compact(shown[4]!)}</strong> in the middle 80%</p>
        </div>
      )}
    </div>
  );
}
