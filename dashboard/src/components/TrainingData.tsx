import { useEffect, useState } from "react";
import { getDataset, getFeature, getRows, type Dataset, type Feature, type FeatureDetail, type RowPage } from "../api";
import { RangeChart } from "../charts/RangeChart";
import { percent, targetColor, tidy } from "../format";
import { Choice } from "./Choice";

const FIRST = "registry_total"; // differs clearly between the targets
const ALL = "all";

/** Loads again whenever `load` changes, and ignores answers that arrive too late. */
function useLoaded<T>(load: () => Promise<T>, inputs: unknown[]) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let current = true;
    load().then(
      (result) => { if (current) { setData(result); setError(null); } },
      (problem) => { if (current) setError(problem instanceof Error ? problem.message : "Something went wrong"); },
    );
    return () => { current = false; };
  }, inputs);
  return { data, error };
}

/** The prepared features and target that came from the ML work. */
export function TrainingData({ connected }: { connected: boolean }) {
  const { data, error } = useLoaded(getDataset, [connected]);
  return (
    <section id="data" aria-labelledby="data-title">
      <h2 id="data-title">What the <mark>training data</mark> looks like</h2>
      {data ? <Explorer dataset={data} /> : (
        <p className="lede">{error ? `The training data could not be loaded: ${error}` : "Loading the training data."}</p>
      )}
    </section>
  );
}

function Explorer({ dataset }: { dataset: Dataset }) {
  const { rows, features, targets } = dataset;
  const [name, setName] = useState(features.find((f) => f.name === FIRST)?.name ?? features[0]!.name);
  const feature = features.find((f) => f.name === name)!;
  const { data: detail, error } = useLoaded(() => getFeature(name), [name]);

  return (
    <>
      <p className="lede">
        {rows.toLocaleString()} records of Windows programs, each with {features.length} features and one target: what
        the program really is. Some programs appear more than once.
      </p>
      <div className="charts data">
        <figure className="card">
          <figcaption>
            <h3>Target: records of each kind</h3>
            <p>From target.csv</p>
          </figcaption>
          <Targets targets={targets} rows={rows} />
        </figure>
        <figure className="card">
          <figcaption>
            <div className="picker">
              <label htmlFor="feature">Feature</label>
              <FeatureSelect features={features} value={name} onChange={setName} />
            </div>
            <h3>{feature.label ?? feature.name}, for each target</h3>
            <p>
              {feature.numeric ? "Dot: the middle file. Bar: the middle half. Line: the middle 80%."
                : "Share of each target’s records with each value."}
              {!feature.used && " The shared file scanner does not use this feature."}
            </p>
          </figcaption>
          {error ? <p className="quiet">This feature could not be loaded: {error}</p>
            : detail && <FeatureChart detail={detail} label={feature.label ?? feature.name} />}
        </figure>
      </div>
      <Records features={features} targets={targets.map((t) => t.name)} selected={name} />
    </>
  );
}

function Targets({ targets, rows }: { targets: Dataset["targets"]; rows: number }) {
  const most = Math.max(...targets.map((t) => t.count));
  return (
    <ul className="targets">
      {targets.map(({ name, count }) => (
        <li key={name}>
          <p><span>{name}</span><span><strong>{count.toLocaleString()}</strong> <span className="quiet">{percent(count / rows)}</span></span></p>
          <i style={{ width: `${(count / most) * 100}%`, background: targetColor(name) }} />
        </li>
      ))}
    </ul>
  );
}

function FeatureSelect({ features, value, onChange }: { features: Feature[]; value: string; onChange: (name: string) => void }) {
  const options = (numeric: boolean) => features.filter((f) => f.numeric === numeric)
    .map((f) => <option key={f.name} value={f.name}>{f.name}</option>);
  return (
    <select id="feature" value={value} onChange={(event) => onChange(event.target.value)}>
      <optgroup label="Numbers">{options(true)}</optgroup>
      <optgroup label="Text">{options(false)}</optgroup>
    </select>
  );
}

function FeatureChart({ detail, label }: { detail: FeatureDetail; label: string }) {
  if (detail.numeric) return <RangeChart groups={detail.groups} label={label} />;
  const cell = (target: string, share: number) => (
    <td key={target} style={{ background: `color-mix(in oklab, var(--green) ${Math.round(share * 45)}%, var(--surface))` }}>{percent(share)}</td>
  );
  return (
    <div className="table-scroll" tabIndex={0} role="group" aria-label={`${label} by target`}>
      <table className="heat">
        <thead>
          <tr><th scope="col">Value</th>{detail.groups.map((g) => <th key={g.target} scope="col">{g.target}</th>)}</tr>
        </thead>
        <tbody>
          {detail.values.map((value, i) => (
            <tr key={value}>
              <th scope="row">{tidy(value)}</th>
              {detail.groups.map((g) => cell(g.target, g.shares[i]!))}
            </tr>
          ))}
          <tr>
            <th scope="row">Any other value</th>
            {detail.groups.map((g) => cell(g.target, Math.max(0, 1 - g.shares.reduce((a, b) => a + b, 0))))}
          </tr>
        </tbody>
      </table>
    </div>
  );
}

function Records({ features, targets, selected }: { features: Feature[]; targets: string[]; selected: string }) {
  const [target, setTarget] = useState(ALL);
  const [page, setPage] = useState(1);
  const { data, error } = useLoaded<RowPage>(() => getRows(target === ALL ? null : target, page), [target, page]);
  const pages = data ? Math.max(1, Math.ceil(data.total / data.size)) : 1;
  // The feature shown in the chart comes first, so the table needs no searching.
  const columns = features.map((f, index) => ({ ...f, index }))
    .sort((a, b) => Number(b.name === selected) - Number(a.name === selected));
  const options = [[ALL, "All"], ...targets.map((t) => [t, t])] as [string, string][];

  return (
    <div className="card records">
      <h3>The records themselves</h3>
      <p className="quiet">Rows of features.csv, each beside its target. Scroll sideways to see all {features.length} features.</p>
      <div className="controls">
        <Choice name="target" legend="Target" options={options} value={target}
          onChange={(next) => { setTarget(next); setPage(1); }} />
      </div>
      {error && <p className="quiet">The records could not be loaded: {error}</p>}
      {data && (
        <>
          <div className="table-scroll" tabIndex={0} role="group" aria-label="Training records">
            <table>
              <thead>
                <tr>
                  <th scope="col">Row</th><th scope="col">Target</th>
                  {columns.map((c) => <th key={c.name} scope="col" className={c.name === selected ? "picked" : undefined}>{c.name}</th>)}
                </tr>
              </thead>
              <tbody>
                {data.rows.map((row) => (
                  <tr key={row.number}>
                    <th scope="row">{row.number.toLocaleString()}</th>
                    <td><i className="swatch" style={{ background: targetColor(row.target) }} />{row.target}</td>
                    {columns.map((c) => {
                      const value = row.values[c.index]!;
                      return <td key={c.name} className={c.name === selected ? "picked" : undefined} title={c.numeric ? undefined : tidy(value)}>{c.numeric ? number(value) : tidy(value)}</td>;
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="pager">
            <button disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button>
            <button disabled={page >= pages} onClick={() => setPage(page + 1)}>Next</button>
            <p className="quiet" role="status">Page {page.toLocaleString()} of {pages.toLocaleString()}, {data.total.toLocaleString()} records</p>
          </div>
        </>
      )}
    </div>
  );
}

const number = (value: string) => (value === "" ? "–" : Number(value).toLocaleString());
