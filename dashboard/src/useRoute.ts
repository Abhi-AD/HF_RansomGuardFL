import { useEffect, useState } from "react";

export const PAGES = [
  ["", "Home", ""],
  ["monitor", "Live monitor", "What is happening now. Simulate an attack and read the incident log."],
  ["history", "History", "Past attacks: when, where and how often."],
  ["learning", "Learning", "Is learning together better than learning alone?"],
  ["research", "Research", "The federated model from our ML notebooks, and how far to trust it."],
  ["data", "Data", "What the file scanner learned from."],
  ["check", "Check a file", "Ask the shared model about a program."],
] as const;

export type Page = (typeof PAGES)[number][0];

function read(): { page: Page; anchor: string | null } {
  let name = window.location.hash.replace(/^#\/?/, "");
  if (name === "overview") name = "history"; // its old name, kept for bookmarks
  if (name === "alerts") return { page: "monitor", anchor: "alerts" }; // the log lives there
  return { page: PAGES.find(([id]) => id === name)?.[0] ?? "", anchor: null };
}

/** Which page to show. It is kept after the # so that reload, back and bookmarks all work. */
export function useRoute(): Page {
  const [route, setRoute] = useState(read);

  useEffect(() => {
    const onChange = () => setRoute(read());
    window.addEventListener("hashchange", onChange);
    return () => window.removeEventListener("hashchange", onChange);
  }, []);

  useEffect(() => {
    const title = PAGES.find(([id]) => id === route.page)?.[1];
    document.title = route.page ? `${title} | RansomGuard FL` : "RansomGuard FL";
    const target = route.anchor && document.getElementById(route.anchor);
    if (target) target.scrollIntoView();
    else window.scrollTo({ top: 0, behavior: "instant" });
  }, [route]);

  return route.page;
}
