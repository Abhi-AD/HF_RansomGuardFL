type Props = {
  /** What is being listed, such as "records". */
  unit: string;
  page: number;
  pages: number;
  total: number;
  onPage: (page: number) => void;
};

/** The first page, the last, and those beside the current one. 0 marks a gap. */
function numbers(page: number, pages: number): number[] {
  const shown = [...new Set([1, page - 1, page, page + 1, pages])]
    .filter((n) => n >= 1 && n <= pages)
    .sort((a, b) => a - b);
  return shown.flatMap((n, i) => (i > 0 && n - shown[i - 1]! > 1 ? [0, n] : [n]));
}

export function Pagination({ unit, page, pages, total, onPage }: Props) {
  return (
    <nav className="pagination" aria-label={`Pages of ${unit}`}>
      {pages > 1 && (
        <ul>
          <li><button disabled={page <= 1} onClick={() => onPage(page - 1)}>Previous</button></li>
          {numbers(page, pages).map((n, i) => (
            <li key={n || `gap-${i}`}>
              {n === 0 ? <span aria-hidden="true">…</span> : (
                <button aria-label={`Page ${n}`} aria-current={n === page ? "page" : undefined} onClick={() => onPage(n)}>
                  {n.toLocaleString()}
                </button>
              )}
            </li>
          ))}
          <li><button disabled={page >= pages} onClick={() => onPage(page + 1)}>Next</button></li>
        </ul>
      )}
      <p className="quiet" role="status">Page {page.toLocaleString()} of {pages.toLocaleString()}, {total.toLocaleString()} {unit}</p>
    </nav>
  );
}
