/** A clean top for a share axis (0 to 1) that fits the largest value. */
export function niceTop(largest: number): number {
  return [0.05, 0.1, 0.2, 0.3, 0.4, 0.5, 1].find((top) => largest <= top) ?? 1;
}

/** Tick values from 0 to `top`, in steps that print as whole percentages. */
export function ticks(top: number): number[] {
  const step = top <= 0.05 ? 0.01 : top <= 0.1 ? 0.02 : top <= 0.3 ? 0.05 : top <= 0.5 ? 0.1 : 0.25;
  return Array.from({ length: Math.round(top / step) + 1 }, (_, i) => i * step);
}
