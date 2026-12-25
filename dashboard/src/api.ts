export type Metrics = {
  precision: number;
  recall: number;
  f1: number;
  false_positive_rate: number;
  ransomware_recall?: number;
};

export type ByModel = { files: Metrics; activity: Metrics };

export type Machine = {
  id: string;
  profile: string;
  raw_bytes: number;
  windows: number;
  files: number;
  bytes_sent: number;
  online: boolean;
  risk: number | null;
  suspicious: boolean;
};

export type Round = {
  number: number;
  federated: ByModel;
  alone: Record<string, ByModel>;
  rejected: Record<string, string>;
};

export type Run = {
  id: number;
  total_rounds: number;
  status: "running" | "completed" | "failed";
  message: string | null;
  rounds: Round[];
};

export type Alert = {
  id: number;
  client_id: string;
  risk: number;
  reasons: { feature: string; value: number }[];
  simulated: boolean;
  reviewed: boolean;
  created_at: string;
};

export type FileKind = "ransomware" | "safe" | "other";

/** What the research model from the notebooks says about the same file. */
export type SecondOpinion = { risk: number; dangerous: boolean; learned_from_it: boolean };

export type FileResult = {
  second: SecondOpinion | null;
  name: string;
  dangerous: boolean;
  risk: number;
  actual: string;
  correct: boolean;
  reasons: { label: string; value: number; typical: number }[];
};

/** The round being collected now, while training is running. */
export type Progress = { round: number; responded: string[]; participants: string[] };

export type Feature = { name: string; label: string | null; numeric: boolean; used: boolean };
export type Dataset = { rows: number; targets: { name: string; count: number }[]; features: Feature[] };
/** `percentiles` holds the 10th, 25th, 50th, 75th and 90th. */
export type TargetRange = { target: string; percentiles: number[] | null };
export type FeatureDetail =
  | { name: string; numeric: true; groups: TargetRange[] }
  | { name: string; numeric: false; values: string[]; groups: { target: string; shares: number[] }[] };
export type RowPage = { total: number; size: number; rows: { number: number; target: string; values: string[] }[] };

export type Period = "15m" | "1h" | "24h";
export type AlertSummary = {
  total: number;
  false_alarms: number;
  open: number;
  by_client: Record<string, number>;
  signs: { feature: string; count: number }[];
  buckets: { start: string; counts: Record<string, number> }[];
};

export type Snapshot = {
  machines: Machine[];
  run: Run | null;
  progress: Progress | null;
  alerts: Alert[];
};

async function request<T>(path: string, method = "GET", body?: unknown): Promise<T> {
  const response = await fetch(`/api${path}`, {
    method,
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) {
    const error: { detail?: unknown } | null = await response.json().catch(() => null);
    throw new Error(
      typeof error?.detail === "string" ? error.detail : `The server returned ${response.status}`,
    );
  }
  return (response.status === 204 ? undefined : await response.json()) as T;
}

export async function getSnapshot(): Promise<Snapshot> {
  const [machines, latest, alerts] = await Promise.all([
    request<Machine[]>("/clients"),
    request<{ run: Run | null; progress: Progress | null }>("/runs/latest"),
    request<Alert[]>("/alerts"),
  ]);
  return { machines, run: latest.run, progress: latest.progress, alerts };
}

export const getDataset = () => request<Dataset>("/dataset");
export const getFeature = (name: string) => request<FeatureDetail>(`/dataset/features/${encodeURIComponent(name)}`);
export const getRows = (target: string | null, page: number, search: string) =>
  request<RowPage>(`/dataset/rows?${new URLSearchParams({
    page: String(page), ...(target && { target }), ...(search && { search }),
  })}`);

export const startTraining = () => request("/runs", "POST", {});
export const simulateAttack = (id: string, attack: string) =>
  request(`/clients/${id}/simulate`, "POST", { attack });
export const reviewAlert = (id: number) => request(`/alerts/${id}`, "PATCH", { reviewed: true });
export const getAlertSummary = (period: Period) => request<AlertSummary>(`/alerts/summary?period=${period}`);
export type FileReportData = {
  md5: string;
  sha1: string;
  type: string;
  dangerous: boolean;
  risk: number;
  actual: string | null;
  second: SecondOpinion | null;
  reasons: { label: string; value: number; typical: number }[];
  behaviour: { label: string; value: number; typical: number }[];
};

export type Scores = { accuracy: number; precision: number; recall: number; f1: number };
export type Tested = Scores & {
  files: number;
  auc: number;
  confusion: { tn: number; fp: number; fn: number; tp: number };
};
export type Research = {
  setup: {
    clients: number; rounds: number; local_epochs: number; features: number;
    layers: number[]; train_files: number; test_files: number;
  };
  federated: Tested;
  new_programs: Tested;
  repeated_test_files: number;
  verdict_features: string[];
  kinds: { name: string; files: number; flagged: number }[];
  roc: [number, number][];
  rounds: (Scores & { round: number; loss: number; auc: number })[];
  others: (Scores & { name: string })[];
};
export const getResearch = () => request<Research>("/research");

export const sampleUrl = (kind: FileKind) => `/api/files/sample/${kind}`;
export const uploadReport = (csv: string) => request<FileReportData>("/files/report", "POST", { csv });
export const checkFile = (kind: FileKind) => request<FileResult>("/files/check", "POST", { kind });
