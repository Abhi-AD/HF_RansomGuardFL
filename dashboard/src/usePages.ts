import { useState } from "react";

/** Pages through a list that is already loaded. The page stays valid when the list shrinks. */
export function usePages<T>(items: T[], size: number) {
  const [wanted, setPage] = useState(1);
  const pages = Math.max(1, Math.ceil(items.length / size));
  const page = Math.min(wanted, pages);
  return { shown: items.slice((page - 1) * size, page * size), page, pages, setPage };
}
