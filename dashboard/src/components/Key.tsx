import { learnerColor, learnerDash, TOGETHER } from "../format";

/** A short sample of a learner's line, for legends and tooltips. */
export function Key({ id }: { id: string }) {
  return (
    <svg className="key" viewBox="0 0 24 6" aria-hidden="true" style={{ color: learnerColor(id) }}>
      <path className={id === TOGETHER ? "line lead" : "line"} d="M2 3H22" strokeDasharray={learnerDash(id)} />
    </svg>
  );
}
