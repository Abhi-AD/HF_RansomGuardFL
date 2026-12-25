import type { SecondOpinion as Opinion } from "../api";
import { percent } from "../format";

export function SecondOpinion({ opinion }: { opinion: Opinion }) {
  return (
    <p className="second">
      <strong>Second opinion</strong> from the <a href="#/research">research model</a>:{" "}
      {opinion.dangerous ? "dangerous" : "safe"}, risk {percent(opinion.risk)}.
      <span className="quiet">
        It reads the dataset’s full record, including the test machine’s own verdicts.
        {opinion.learned_from_it && " It also learned from this program, so this is not a fair test."}
      </span>
    </p>
  );
}
