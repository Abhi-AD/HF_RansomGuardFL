import type { Tested } from "../api";

/** What the files really were, against what the model said. */
export function ConfusionMatrix({ confusion: { tn, fp, fn, tp } }: Pick<Tested, "confusion">) {
  const cell = (count: number, right: boolean, meaning: string) => (
    <td className={right ? "right" : "wrong"}>
      <strong>{count.toLocaleString()}</strong>
      <span>{meaning}</span>
    </td>
  );
  return (
    <div className="table-scroll">
      <table className="matrix">
        <thead>
          <tr><th scope="col">Really was</th><th scope="col">Called safe</th><th scope="col">Called malware</th></tr>
        </thead>
        <tbody>
          <tr><th scope="row">Safe</th>{cell(tn, true, "Correct")}{cell(fp, false, "False alarm")}</tr>
          <tr><th scope="row">Malware</th>{cell(fn, false, "Missed")}{cell(tp, true, "Caught")}</tr>
        </tbody>
      </table>
    </div>
  );
}
