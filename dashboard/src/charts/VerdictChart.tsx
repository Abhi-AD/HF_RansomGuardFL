import type { FileResult } from "../api";
import { useWidth } from "./useWidth";

const HEIGHT = 200;
const EDGE = { top: 34, bottom: 42, side: 12 };
const COLUMN = 16;

export const isSafe = (result: FileResult) => result.actual === "Safe program";

/** Every file checked so far, placed by the risk the model gave it. */
export function VerdictChart({ results }: { results: FileResult[] }) {
  const [ref, width] = useWidth();
  const plotWidth = Math.max(0, width - EDGE.side * 2);
  const base = HEIGHT - EDGE.bottom;
  const x = (risk: number) => EDGE.side + risk * plotWidth;

  // Files with a similar risk are stacked, and tall stacks are squeezed to fit.
  // An even number of columns keeps every stack on one side of the middle line.
  const columns = 2 * Math.max(1, Math.floor(plotWidth / 2 / COLUMN));
  const columnOf = (risk: number) => Math.min(columns - 1, Math.floor(risk * columns));
  const heights = new Map<number, number>();
  for (const { risk } of results) heights.set(columnOf(risk), (heights.get(columnOf(risk)) ?? 0) + 1);

  const filled = new Map<number, number>();
  const marks = results.map((result) => {
    const column = columnOf(result.risk);
    const level = filled.get(column) ?? 0;
    filled.set(column, level + 1);
    const gap = Math.min(14, (base - EDGE.top - 14) / heights.get(column)!);
    return { result, cx: x((column + 0.5) / columns), cy: base - 10 - level * gap };
  });

  return (
    <div className="plot" ref={ref} style={{ height: HEIGHT }}>
      {width > 0 && (
        <svg width={width} height={HEIGHT} role="img" aria-label={`${results.length} checked files, placed by risk from 0 to 100`}>
          <text className="name" x={EDGE.side} y={14}>Judged safe</text>
          <text className="name" x={width - EDGE.side} y={14} textAnchor="end">Judged dangerous</text>
          <line className="axis" x1={EDGE.side} x2={width - EDGE.side} y1={base} y2={base} />
          <line className="limit" x1={x(0.5)} x2={x(0.5)} y1={4} y2={base} />
          <text className="tick" x={x(0)} y={base + 18}>0</text>
          <text className="tick" x={x(0.5)} y={base + 18} textAnchor="middle">50</text>
          <text className="tick" x={x(1)} y={base + 18} textAnchor="end">100</text>
          <text className="tick" x={x(0.5)} y={HEIGHT - 4} textAnchor="middle">Risk score</text>
          {marks.map(({ result, cx, cy }, index) => (
            <g key={index} className={isSafe(result) ? "file safe" : "file harmful"}>
              <title>{`${result.name}: ${result.actual}, risk ${Math.round(result.risk * 100)}`}</title>
              {index === marks.length - 1 && <circle className="latest" cx={cx} cy={cy} r="10" />}
              {isSafe(result) ? <circle cx={cx} cy={cy} r="5" />
                : <path d={`M${cx} ${cy - 6.5}l6.5 6.5l-6.5 6.5l-6.5 -6.5z`} />}
            </g>
          ))}
        </svg>
      )}
      {results.length === 0 && <p className="plot-empty">Each file you check lands here.</p>}
    </div>
  );
}
