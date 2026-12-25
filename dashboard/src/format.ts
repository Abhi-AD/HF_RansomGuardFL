export const machineName = (id: string) => id.replace(/^client_/, "Machine ");

const WORKLOADS: Record<string, string> = {
  office: "Office computer",
  developer: "Developer workstation",
  file_server: "File server",
};
export const workload = (profile: string) => WORKLOADS[profile] ?? profile;

export const percent = (value: number) => `${(value * 100).toFixed(1)}%`;

export function bytes(value: number): string {
  if (value < 1000) return `${value} B`;
  if (value < 1_000_000) return `${(value / 1000).toFixed(0)} KB`;
  return `${(value / 1_000_000).toFixed(1)} MB`;
}

export function reason({ feature, value }: { feature: string; value: number }): string {
  const n = Math.round(value);
  switch (feature) {
    case "files_created": return `${n} files created`;
    case "files_written": return `${n} files overwritten`;
    case "files_renamed": return `${n} files renamed`;
    case "files_deleted": return `${n} files deleted`;
    case "folders_touched": return `${n} folders touched`;
    case "entropy_increase": return `Files became more random (+${value.toFixed(1)} entropy)`;
    case "high_entropy_share": return `${Math.round(value * 100)}% of changed files look encrypted`;
    case "suspicious_process_starts": return "An Office app started a command shell";
    default: return `${feature}: ${value}`;
  }
}
