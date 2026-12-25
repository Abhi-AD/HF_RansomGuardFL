import { computerName, learnerColor } from "../format";

/** A computer's name beside its own colour, the same one the charts use. */
export function ComputerName({ id }: { id: string }) {
  return (
    <span className="computer">
      <i className="swatch" style={{ background: learnerColor(id) }} aria-hidden="true" />
      {computerName(id)}
    </span>
  );
}
