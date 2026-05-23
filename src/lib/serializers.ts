import type { Repository, SyncJob, User } from "@prisma/client";

export function serializeUser(
  user: User,
  extras: { repoCount: number; repoLimit: number | null },
) {
  return {
    id: user.id,
    githubId: user.githubId,
    githubLogin: user.githubLogin,
    email: user.email,
    avatarUrl: user.avatarUrl,
    plan: user.plan,
    role: user.role,
    openrouterModel: user.openrouterModel,
    hasOpenrouterKey: Boolean(user.openrouterApiKeyEncrypted),
    notifyEmail: user.notifyEmail,
    repoCount: extras.repoCount,
    repoLimit: extras.repoLimit,
  };
}

export function serializeJob(job: SyncJob) {
  return {
    id: job.id,
    branch: job.branch,
    commitSha: job.commitSha,
    triggerEvent: job.triggerEvent,
    status: job.status,
    blocksTranslated: job.blocksTranslated,
    blocksSkipped: job.blocksSkipped,
    blocksFailed: job.blocksFailed,
    errorMessage: job.errorMessage,
    startedAt: job.startedAt?.toISOString() ?? null,
    completedAt: job.completedAt?.toISOString() ?? null,
    createdAt: job.createdAt.toISOString(),
  };
}

export function serializeRepo(
  repo: Repository,
  extras?: {
    latestJob?: SyncJob | null;
    installation?: { accountLogin: string; accountType: string };
    stats?: { blocksCached: number; targetLanguageCount: number };
    configYaml?: unknown;
  },
) {
  const targets = Array.isArray(repo.targetLanguages)
    ? (repo.targetLanguages as string[])
    : [];
  return {
    id: repo.id,
    fullName: repo.fullName,
    status: repo.status,
    baselineLanguage: repo.baselineLanguage,
    baselineFilePath: repo.baselineFilePath,
    targetLanguages: targets,
    openrouterModel: repo.openrouterModel,
    lastSyncedAt: repo.lastSyncedAt?.toISOString() ?? null,
    confirmedAt: repo.confirmedAt?.toISOString() ?? null,
    createdAt: repo.createdAt.toISOString(),
    ...(extras?.latestJob !== undefined
      ? {
          latestJob: extras.latestJob ? serializeJob(extras.latestJob) : null,
        }
      : {}),
    ...(extras?.installation ? { installation: extras.installation } : {}),
    ...(extras?.stats ? { stats: extras.stats } : {}),
    ...(extras?.configYaml !== undefined
      ? { configYaml: extras.configYaml }
      : {}),
  };
}

export function serializeRepoEvent(repo: Repository) {
  return {
    id: repo.id,
    fullName: repo.fullName,
    status: repo.status,
    lastSyncedAt: repo.lastSyncedAt?.toISOString() ?? null,
  };
}
