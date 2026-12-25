export type Stat = { label: string; value: string; note: string };

export function StatCards({ stats }: { stats: Stat[] }) {
  return (
    <dl className="stats">
      {stats.map(({ label, value, note }) => (
        <div key={label} className="card stat">
          <dt>{label}</dt>
          <dd>{value}</dd>
          <dd className="note">{note}</dd>
        </div>
      ))}
    </dl>
  );
}
