import { useState } from "react";
import { learnerColor, learnerName, percent, TOGETHER } from "../format";
import { niceTop, ticks } from "./scale";
import { useWidth } from "./useWidth";

export type Point = { id: string; caught: number; flagged: number };

type Box = { left: number; right: number; top: number; bottom: number };
type Label = { x: number; y: number; anchor: "start" | "end" | "middle"; left: number };

const HEIGHT = 320;
const EDGE = { top: 16, right: 18, bottom: 44, left: 48 };

const overlaps = (a: Box, b: Box) =>
  a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;

/** "Developer computer" becomes "Developer" where there is little room. */
const shortName = (id: string, width: number) =>
  width < 340 ? learnerName(id).replace(" computer", "").replace("File server", "Server") : learnerName(id);

/** Puts each name beside its dot, on the first side with clear space. */
function placeLabels(dots: { id: string; x: number; y: number }[], width: number): Record<string, Label> {
  const taken: Box[] = dots.map(({ x, y }) => ({ left: x - 9, right: x + 9, top: y - 9, bottom: y + 9 }));
  const labels: Record<string, Label> = {};
  for (const { id, x, y } of dots) {
    const size = shortName(id, width).length * 7.6;
    const box = (label: Label): Box =>
      ({ left: label.left, right: label.left + size, top: label.y - 9, bottom: label.y + 9 });
    const sides: Label[] = [
      { x: x + 13, y, anchor: "start", left: x + 13 },
      { x: x - 13, y, anchor: "end", left: x - 13 - size },
      { x, y: y + 21, anchor: "middle", left: x - size / 2 },
      { x, y: y - 21, anchor: "middle", left: x - size / 2 },
      { x: x + 8, y: y + 19, anchor: "start", left: x + 8 },
      { x: x + 8, y: y - 19, anchor: "start", left: x + 8 },
    ];
    // On a small phone the name may not fit beside its dot, so it moves up or down but stays in view.
    const left = Math.max(EDGE.left, Math.min(x - size / 2, width - size));
    for (const shift of [21, -21, 30, -30, 40, -40, 52, -52]) sides.push({ x: left, y: y + shift, anchor: "start", left });
    const chosen = sides.find((side) => side.left >= EDGE.left && side.left + size <= width
      && side.y > 8 && side.y < HEIGHT - EDGE.bottom - 6
      && !taken.some((other) => overlaps(box(side), other))) ?? sides.at(-1)!;
    taken.push(box(chosen));
    labels[id] = chosen;
  }
  return labels;
}

/** Threats caught against false alarms. The best place to be is the top left. */
export function TradeoffChart({ points, label }: { points: Point[]; label: string }) {
  const [ref, width] = useWidth();
  const [active, setActive] = useState<string | null>(null);

  const end = niceTop(Math.max(0, ...points.map((p) => p.flagged)));
  const plotWidth = Math.max(0, width - EDGE.left - EDGE.right);
  const plotHeight = HEIGHT - EDGE.top - EDGE.bottom;
  const x = (value: number) => EDGE.left + (value / end) * plotWidth;
  const y = (value: number) => EDGE.top + (1 - value) * plotHeight;
  const labels = placeLabels(points.map((p) => ({ id: p.id, x: x(p.flagged), y: y(p.caught) })), width);
  const shown = points.find((p) => p.id === active);

  return (
    <div className="plot" ref={ref} style={{ height: HEIGHT }}>
      {width > 0 && (
        <svg width={width} height={HEIGHT} role="group" aria-label={`${label} against safe wrongly flagged`}>
          {ticks(1).map((tick) => (
            <g key={tick}>
              <line className={tick === 0 ? "axis" : "grid"} x1={EDGE.left} x2={width - EDGE.right} y1={y(tick)} y2={y(tick)} />
              <text className="tick" x={EDGE.left - 8} y={y(tick)} dy="0.35em" textAnchor="end">{percent(tick)}</text>
            </g>
          ))}
          {ticks(end).map((tick) => (
            <text key={tick} className="tick" x={x(tick)} y={HEIGHT - EDGE.bottom + 20} textAnchor="middle">{percent(tick)}</text>
          ))}
          <text className="tick" x={EDGE.left + plotWidth / 2} y={HEIGHT - 4} textAnchor="middle">Safe wrongly flagged</text>
          {points.map(({ id, caught, flagged }) => {
            const name = labels[id]!;
            return (
              <g key={id} className="point" tabIndex={0} role="img" style={{ color: learnerColor(id) }}
                aria-label={`${learnerName(id)}: ${percent(caught)} caught, ${percent(flagged)} wrongly flagged`}
                onPointerEnter={() => setActive(id)} onPointerLeave={() => setActive(null)}
                onFocus={() => setActive(id)} onBlur={() => setActive(null)}>
                <circle cx={x(flagged)} cy={y(caught)} r="16" fill="transparent" />
                <circle className="dot" cx={x(flagged)} cy={y(caught)} r={id === TOGETHER ? 9 : 6} />
                <text className={id === TOGETHER ? "name lead" : "name"} x={name.x} y={name.y} dy="0.35em"
                  textAnchor={name.anchor}>{shortName(id, width)}</text>
              </g>
            );
          })}
        </svg>
      )}
      {points.length === 0 && <p className="plot-empty">Results appear after the first round.</p>}
      {shown && (
        <div className="tooltip" role="status" style={{
          top: Math.min(y(shown.caught) + 30, HEIGHT - 130),
          ...(x(shown.flagged) > width / 2 ? { right: width - x(shown.flagged) } : { left: x(shown.flagged) }),
        }}>
          <p>{learnerName(shown.id)}</p>
          <p><strong>{percent(shown.caught)}</strong> caught</p>
          <p><strong>{percent(shown.flagged)}</strong> wrongly flagged</p>
        </div>
      )}
    </div>
  );
}
