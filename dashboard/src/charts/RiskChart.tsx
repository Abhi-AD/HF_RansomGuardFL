import { useState } from "react";
import { HISTORY_MS, type RiskPoint } from "../useSnapshot";
import { useWidth } from "./useWidth";

const HEIGHT = 150;
const EDGE = { top: 10, right: 8, bottom: 24, left: 32 };
const ALERT_AT = 0.8; // the server's default alert threshold

/** One computer's risk score over the last 90 seconds. */
export function RiskChart({ points, name, color }: { points: RiskPoint[]; name: string; color: string }) {
  const [ref, width] = useWidth();
  const [pointer, setPointer] = useState<number | null>(null);

  const first = points[0];
  const last = points.at(-1);
  const now = last?.time ?? 0;
  const plotWidth = Math.max(0, width - EDGE.left - EDGE.right);
  const plotHeight = HEIGHT - EDGE.top - EDGE.bottom;
  const x = (time: number) => EDGE.left + (1 - (now - time) / HISTORY_MS) * plotWidth;
  const y = (risk: number) => EDGE.top + (1 - risk) * plotHeight;

  const line = points.map((p, i) => `${i ? "L" : "M"}${x(p.time).toFixed(1)} ${y(p.risk).toFixed(1)}`).join("");
  const distance = (p: RiskPoint) => Math.abs(x(p.time) - (pointer ?? 0));
  const shown = pointer === null || !last ? null
    : points.reduce((best, p) => (distance(p) < distance(best) ? p : best), last);
  const marked = shown ?? last;

  return (
    <div className="plot" ref={ref} style={{ height: HEIGHT, color }}>
      {width > 0 && (
        <svg width={width} height={HEIGHT} role="img"
          aria-label={`${name}: risk over the last 90 seconds, now ${last ? Math.round(last.risk * 100) : "unknown"} out of 100. Alerts start at 80.`}
          onPointerMove={(event) => setPointer(event.clientX - event.currentTarget.getBoundingClientRect().left)}
          onPointerLeave={() => setPointer(null)}>
          {[0, 1].map((tick) => (
            <g key={tick}>
              <line className={tick ? "grid" : "axis"} x1={EDGE.left} x2={width - EDGE.right} y1={y(tick)} y2={y(tick)} />
              <text className="tick" x={EDGE.left - 6} y={y(tick)} dy="0.35em" textAnchor="end">{tick * 100}</text>
            </g>
          ))}
          <line className="limit" x1={EDGE.left} x2={width - EDGE.right} y1={y(ALERT_AT)} y2={y(ALERT_AT)} />
          <text className="tick" x={EDGE.left + 4} y={y(ALERT_AT) + 16}>Alert at 80</text>
          <text className="tick" x={EDGE.left} y={HEIGHT - 5}>90 s ago</text>
          <text className="tick" x={width - EDGE.right} y={HEIGHT - 5} textAnchor="end">Now</text>
          {first && <path className="area" d={`${line}L${x(now)} ${y(0)}L${x(first.time)} ${y(0)}Z`} />}
          {first && <path className="line" d={line} />}
          {marked && <circle className="dot" cx={x(marked.time)} cy={y(marked.risk)} r="4.5" />}
        </svg>
      )}
      {shown && (
        <div className="tooltip" style={x(shown.time) > width / 2
          ? { right: width - x(shown.time) + 12, top: 36 } : { left: x(shown.time) + 12, top: 36 }}>
          <p><strong>{Math.round(shown.risk * 100)}</strong> risk, {Math.round((now - shown.time) / 1000)} s ago</p>
        </div>
      )}
    </div>
  );
}
