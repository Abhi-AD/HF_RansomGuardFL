import { percent } from "../format";
import { useWidth } from "./useWidth";

const HEIGHT = 280;
const EDGE = { top: 12, right: 18, bottom: 44, left: 48 };
const TICKS = [0, 0.25, 0.5, 0.75, 1];

/** Malware caught against safe files wrongly flagged, as the alert line moves. */
export function RocChart({ points, area }: { points: [number, number][]; area: number }) {
  const [ref, width] = useWidth();
  const plot = Math.max(0, width - EDGE.left - EDGE.right);
  const x = (value: number) => EDGE.left + value * plot;
  const y = (value: number) => EDGE.top + (1 - value) * (HEIGHT - EDGE.top - EDGE.bottom);
  const path = points.map(([a, b], i) => `${i ? "L" : "M"}${x(a).toFixed(1)} ${y(b).toFixed(1)}`).join("");

  return (
    <div className="plot" ref={ref} style={{ height: HEIGHT }}>
      {width > 0 && (
        <svg width={width} height={HEIGHT} role="img"
          aria-label={`ROC curve. The area under it is ${area.toFixed(3)}, where 1 is perfect and 0.5 is guessing.`}>
          {TICKS.map((tick) => (
            <g key={tick}>
              <line className={tick === 0 ? "axis" : "grid"} x1={EDGE.left} x2={width - EDGE.right} y1={y(tick)} y2={y(tick)} />
              <text className="tick" x={EDGE.left - 8} y={y(tick)} dy="0.35em" textAnchor="end">{percent(tick)}</text>
              <text className="tick" x={x(tick)} y={HEIGHT - EDGE.bottom + 20} textAnchor="middle">{percent(tick)}</text>
            </g>
          ))}
          <text className="tick" x={EDGE.left + plot / 2} y={HEIGHT - 4} textAnchor="middle">Safe files wrongly flagged</text>
          <line className="guess" x1={x(0)} y1={y(0)} x2={x(1)} y2={y(1)} />
          <path className="line lead roc" d={path} />
        </svg>
      )}
    </div>
  );
}
