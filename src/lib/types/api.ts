export type SerializedUser = {
  id: string;
  githubId: number;
  githubLogin: string;
  email: string | null;
  avatarUrl: string | null;
  plan: "free" | "pro";
  role: string;
  openrouterModel: string;
  hasOpenrouterKey: boolean;
  notifyEmail: boolean;
  repoCount: number;
  repoLimit: number | null;
};

export type SerializedJob = {
  id: string;
  branch: string;
  commitSha: string;
  triggerEvent: string;
  status: string;
  blocksTranslated: number;
  blocksSkipped: number;
  blocksFailed: number;
  errorMessage: string | null;
  startedAt: string | null;
  completedAt: string | null;
  createdAt: string;
};

export type SerializedRepo = {
  id: string;
  fullName: string;
  status: string;
  baselineLanguage: string | null;
  baselineFilePath: string;
  targetLanguages: string[];
  openrouterModel: string | null;
  lastSyncedAt: string | null;
  confirmedAt: string | null;
  createdAt: string;
  latestJob?: SerializedJob | null;
  installation?: { accountLogin: string; accountType: string };
  stats?: { blocksCached: number; targetLanguageCount: number };
  configYaml?: unknown;
};

export type AdminUserRow = {
  id: string;
  githubLogin: string;
  plan: "free" | "pro";
  repoCount: number;
  createdAt: string;
};
