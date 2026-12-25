const COMPUTERS: Record<string, { name: string; seen: string }> = {
  client_1: { name: "Office computer", seen: "ransomware" },
  client_2: { name: "Developer computer", seen: "remote-control trojans" },
  client_3: { name: "File server", seen: "password stealers and other trojans" },
};

/** Example places for the demo. The system does not know where a computer really is. */
const PLACES: Record<string, string> = {
  client_1: "Head office",
  client_2: "Development lab",
  client_3: "Server room",
};
export const placeName = (id: string) => PLACES[id] ?? "Unknown place";

/** What each warning sign means, for people who do not work with computers all day. */
export const SIGNS: Record<string, string> = {
  files_created: "Many new files appeared",
  files_written: "Many files were overwritten",
  files_renamed: "Many files were renamed",
  files_deleted: "Many files were deleted",
  folders_touched: "Many folders were touched",
  entropy_increase: "Contents became scrambled",
  high_entropy_share: "Files look encrypted",
  suspicious_process_starts: "A document opened a command window",
};

export const computerName = (id: string) => COMPUTERS[id]?.name ?? id;
export const hasSeen = (id: string) => COMPUTERS[id]?.seen ?? "its own examples";

/** The shared model is the one green line. Each computer alone has its own colour and line pattern. */
export const TOGETHER = "together";
export const learnerName = (id: string) => (id === TOGETHER ? "All together" : computerName(id));
export const learnerColor = (id: string) =>
  id === TOGETHER || id in COMPUTERS ? `var(--${id})` : "var(--quiet)";
const DASHES: Record<string, string> = { client_1: "7 5", client_2: "1 5", client_3: "10 4 1 4" };
export const learnerDash = (id: string) => DASHES[id];

export const percent = (value: number | undefined) =>
  value === undefined ? "–" : `${Math.round(value * 100)}%`;

/** Safe programs are green and every kind of malware is red, as in the rest of the page. */
export const targetColor = (target: string) => (target === "Benign" ? "var(--good)" : "var(--bad)");

export const compact = (value: number) =>
  Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 }).format(value);

/** Turns "['IMAGE_SCN_CNT_CODE', 'IMAGE_SCN_MEM_READ']" into "CNT_CODE, MEM_READ". */
export const tidy = (value: string) =>
  value.replace(/[[\]']/g, "").replace(/IMAGE_(DLLCHARACTERISTICS|SUBSYSTEM|SCN)_/g, "") || "None";

export function bytes(value: number): string {
  if (value < 1000) return `${value} B`;
  if (value < 1_000_000) return `${(value / 1000).toFixed(0)} KB`;
  return `${(value / 1_000_000).toFixed(1)} MB`;
}

export function reason({ feature, value }: { feature: string; value: number }): string {
  const n = Math.round(value);
  switch (feature) {
    case "files_created": return `${n} new files in 10 seconds`;
    case "files_written": return `${n} files overwritten`;
    case "files_renamed": return `${n} files renamed`;
    case "files_deleted": return `${n} files deleted`;
    case "folders_touched": return `${n} folders affected`;
    case "entropy_increase": return "File contents became scrambled";
    case "high_entropy_share": return `${Math.round(value * 100)}% of changed files look encrypted`;
    case "suspicious_process_starts": return "An Office app started a command window";
    default: return `${feature}: ${value}`;
  }
}
