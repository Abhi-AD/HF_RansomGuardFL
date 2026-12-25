import { useState, type PointerEvent } from "react";
import { Key } from "../components/Key";
import { learnerColor, learnerDash, learnerName, percent, TOGETHER } from "../format";
import { niceTop, ticks } from "./scale";
import { useWidth } from "./useWidth";

export type Series = { id: string; values: (number | undefined)[] };

type Props = { series: Series[]; totalRounds: number; label: string };

const HEIGHT = 320;
const EDGE = { top: 12, right: 14, bottom: 44, left: 44 };

/** One line per learner over the training rounds. Hover or use the arrow keys to read a round. */
export function RoundsChart({ series, totalRounds, label }: Props) {
  const [ref, width] = useWidth();
  const [active, setActive] = useState<number | null>(null);

  const done = Math.max(0, ...series.map((s) => s.values.length));
  const values = series.flatMap((s) => s.values).filter((v) => v !== undefined);
  const top = niceTop(Math.max(0, ...values));
  const plotWidth = Math.max(0, width - EDGE.left - EDGE.right);
  const plotHeight = HEIGHT - EDGE.top - EDGE.bottom;
  const x = (index: number) => EDGE.left + (index / Math.max(1, totalRounds - 1)) * plotWidth;
  const y = (value: number) => EDGE.top + (1 - value / top) * plotHeight;
  const shown = active === null || done === 0 ? null : Math.min(active, done - 1);

  const clamp = (index: number) => Math.max(0, Math.min(done - 1, index));
  const pointAt = (event: PointerEvent<SVGSVGElement>) => {
    const inside = event.clientX - event.currentTarget.getBoundingClientRect().left - EDGE.left;
    setActive(clamp(Math.round((inside / plotWidth) * (totalRounds - 1))));
  };

  const step = totalRounds > 10 ? 5 : 1;
  const roundTicks = Array.from({ length: totalRounds }, (_, i) => i)
    .filter((i) => i === 0 || (i + 1) % step === 0);

  // The shared model is drawn last, on top of the others.
  const drawn = [...series].sort((a, b) => Number(a.id === TOGETHER) - Number(b.id === TOGETHER));

  return (
    <div className="plot" ref={ref} style={{ height: HEIGHT }}>
      {width > 0 && (
        <svg width={width} height={HEIGHT} role="img" tabIndex={0}
          aria-label={`${label}, by training round. Use the left and right arrow keys to read each round.`}
          onPointerMove={pointAt} onPointerDown={pointAt}
          onPointerLeave={() => setActive(null)} onBlur={() => setActive(null)}
          onKeyDown={(event) => {
            const move = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
            if (!move) return;
            event.preventDefault();
            setActive(clamp(shown === null ? done - 1 : shown + move));
          }}>
          {ticks(top).map((tick) => (
            <g key={tick}>
              <line className={tick === 0 ? "axis" : "grid"} x1={EDGE.left} x2={width - EDGE.right} y1={y(tick)} y2={y(tick)} />
              <text className="tick" x={EDGE.left - 8} y={y(tick)} dy="0.35em" textAnchor="end">{percent(tick)}</text>
            </g>
          ))}
          {roundTicks.map((index) => (
            <text key={index} className="tick" x={x(index)} y={HEIGHT - EDGE.bottom + 20} textAnchor="middle">{index + 1}</text>
          ))}
          <text className="tick" x={EDGE.left + plotWidth / 2} y={HEIGHT - 4} textAnchor="middle">Training round</text>

          {shown !== null && <line className="crosshair" x1={x(shown)} x2={x(shown)} y1={EDGE.top} y2={EDGE.top + plotHeight} />}
          {drawn.map(({ id, values: line }) => {
            const path = line.map((value, i) => value === undefined ? "" :
              `${i === 0 || line[i - 1] === undefined ? "M" : "L"}${x(i).toFixed(1)} ${y(value).toFixed(1)}`).join("");
            const at = shown ?? line.length - 1;
            const value = line[at];
            return (
              <g key={id} style={{ color: learnerColor(id) }}>
                <path className={id === TOGETHER ? "line lead" : "line"} d={path} strokeDasharray={learnerDash(id)} />
                {value !== undefined && <circle className="dot" cx={x(at)} cy={y(value)} r={id === TOGETHER ? 6 : 4.5} />}
              </g>
            );
          })}
        </svg>
      )}
      {done === 0 && <p className="plot-empty">The lines appear as training runs.</p>}
      {shown !== null && (
        <div className="tooltip" role="status" style={x(shown) > width / 2
          ? { right: width - x(shown) + 14, top: 12 } : { left: x(shown) + 14, top: 12 }}>
          <p>Round {shown + 1}</p>
          {series.map(({ id, values: line }) => (
            <p key={id}>
              <Key id={id} />
              <strong>{percent(line[shown])}</strong> {learnerName(id)}
            </p>
          ))}
        </div>
      )}
    </div>
  );
}
