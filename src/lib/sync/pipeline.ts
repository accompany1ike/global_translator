import { prisma } from "@/lib/db";
import { decryptSecret } from "@/lib/crypto";
import { CACHE_TTL_DAYS, readmePathForLang } from "@/lib/constants";
import { getInstallationOctokit } from "@/lib/github/app";
import { commitFiles } from "@/lib/github/commit";
import { getDefaultBranch, getFileContent } from "@/lib/github/content";
import {
  isBranchExcluded,
  loadRepoConfigFromGithub,
  mergeRepoSettings,
} from "@/lib/translation/config";
import { injectNavbar } from "@/lib/translation/navbar";
import {
  extractTranslatableText,
  parseMarkdownBlocks,
  type MarkdownBlock,
} from "@/lib/translation/parser";
import { resolveOpenRouterKey, translateText } from "@/lib/translation/openrouter";

export async function runTranslationPipeline(opts: {
  userId: string;
  repositoryId: string;
  jobId: string;
  branch: string;
  fullSync: boolean;
}) {
  const repo = await prisma.repository.findFirst({
    where: { id: opts.repositoryId, userId: opts.userId },
    include: { user: true, installation: true },
  });
  if (!repo) throw new Error("Repository not found");

  const job = await prisma.syncJob.findUnique({ where: { id: opts.jobId } });
  if (!job) throw new Error("Job not found");

  await prisma.syncJob.update({
    where: { id: opts.jobId },
    data: { status: "running", startedAt: new Date() },
  });

  const [owner, name] = repo.fullName.split("/");
  const octokit = await getInstallationOctokit(repo.githubInstallationId);
  const branch = opts.branch || (await getDefaultBranch(octokit, owner, name));

  const getFile = async (path: string) => {
    const f = await getFileContent(octokit, owner, name, path, branch);
    return f?.content ?? null;
  };

  const { config: fileConfig } = await loadRepoConfigFromGithub(getFile);
  const dbTargets = Array.isArray(repo.targetLanguages)
    ? (repo.targetLanguages as string[])
    : [];
  const settings = mergeRepoSettings(
    repo.baselineLanguage,
    dbTargets,
    repo.openrouterModel,
    fileConfig,
    repo.user.openrouterModel,
  );

  if (isBranchExcluded(branch, settings.excludeBranches)) {
    await finalizeJob(opts.jobId, opts.repositoryId, "success", {
      blocksTranslated: 0,
      blocksSkipped: 0,
      blocksFailed: 0,
    });
    return;
  }

  const apiKey = await resolveOpenRouterKey(
    repo.user.id,
    repo.user.plan,
    repo.user.openrouterApiKeyEncrypted,
    decryptSecret,
  );

  const baselinePath =
    repo.baselineFilePath || readmePathForLang(settings.baselineLanguage);
  const baselineFile = await getFileContent(
    octokit,
    owner,
    name,
    baselinePath,
    branch,
  );
  if (!baselineFile) {
    throw new Error(`Baseline file not found: ${baselinePath}`);
  }

  const blocks = parseMarkdownBlocks(baselineFile.content);
  const expiresAt = new Date();
  expiresAt.setDate(expiresAt.getDate() + CACHE_TTL_DAYS);

  let translated = 0;
  let skipped = 0;
  let failed = 0;

  const filesToCommit: { path: string; content: string }[] = [];

  for (const targetLang of settings.targetLanguages) {
    const translatedBlocks: string[] = [];

    for (const block of blocks) {
      try {
        const result = await translateBlock({
          block,
          repositoryId: repo.id,
          branch,
          targetLang,
          fullSync: opts.fullSync,
          expiresAt,
          apiKey,
          model: settings.openrouterModel,
          sourceLang: settings.baselineLanguage,
        });
        if (result.skipped) skipped++;
        else translated++;
        translatedBlocks.push(result.content);
      } catch {
        failed++;
        const cached = await prisma.translationBlock.findUnique({
          where: {
            repositoryId_branch_blockId_targetLang: {
              repositoryId: repo.id,
              branch,
              blockId: block.blockId,
              targetLang,
            },
          },
        });
        translatedBlocks.push(cached?.translatedContent ?? block.markdown);
      }
    }

    let body = translatedBlocks.join("\n\n");

    if (settings.navbarEnabled) {
      body = injectNavbar(body, settings.baselineLanguage, settings.targetLanguages);
    }

    filesToCommit.push({
      path: readmePathForLang(targetLang),
      content: body,
    });

    await prisma.syncJob.update({
      where: { id: opts.jobId },
      data: { blocksTranslated: translated, blocksSkipped: skipped, blocksFailed: failed },
    });
  }

  if (settings.navbarEnabled) {
    const baselineBody = injectNavbar(
      baselineFile.content,
      settings.baselineLanguage,
      settings.targetLanguages,
    );
    if (baselineBody !== baselineFile.content) {
      filesToCommit.push({ path: baselinePath, content: baselineBody });
    }
  }

  if (filesToCommit.length > 0) {
    await commitFiles(
      octokit,
      owner,
      name,
      branch,
      settings.commitMessage,
      filesToCommit,
    );
  }

  await finalizeJob(opts.jobId, opts.repositoryId, failed > 0 ? "failed" : "success", {
    blocksTranslated: translated,
    blocksSkipped: skipped,
    blocksFailed: failed,
    errorMessage: failed > 0 ? `${failed} block(s) failed` : null,
  });
}

async function translateBlock(opts: {
  block: MarkdownBlock;
  repositoryId: string;
  branch: string;
  targetLang: string;
  fullSync: boolean;
  expiresAt: Date;
  apiKey: string;
  model: string;
  sourceLang: string;
}): Promise<{ skipped: boolean; content: string }> {
  const cached = await prisma.translationBlock.findUnique({
    where: {
      repositoryId_branch_blockId_targetLang: {
        repositoryId: opts.repositoryId,
        branch: opts.branch,
        blockId: opts.block.blockId,
        targetLang: opts.targetLang,
      },
    },
  });

  const cacheValid =
    cached &&
    cached.sourceHash === opts.block.sourceHash &&
    cached.expiresAt > new Date() &&
    !opts.fullSync;

  if (cacheValid) {
    return { skipped: true, content: cached.translatedContent };
  }

  const text = extractTranslatableText(opts.block.markdown);
  if (!text) {
    await upsertCache(opts, opts.block.markdown);
    return { skipped: false, content: opts.block.markdown };
  }

  const translated = await translateText({
    apiKey: opts.apiKey,
    model: opts.model,
    sourceLang: opts.sourceLang,
    targetLang: opts.targetLang,
    text,
  });

  await upsertCache(opts, translated);
  return { skipped: false, content: translated };
}

async function upsertCache(
  opts: {
    block: MarkdownBlock;
    repositoryId: string;
    branch: string;
    targetLang: string;
    expiresAt: Date;
  },
  content: string,
) {
  await prisma.translationBlock.upsert({
    where: {
      repositoryId_branch_blockId_targetLang: {
        repositoryId: opts.repositoryId,
        branch: opts.branch,
        blockId: opts.block.blockId,
        targetLang: opts.targetLang,
      },
    },
    create: {
      repositoryId: opts.repositoryId,
      branch: opts.branch,
      blockId: opts.block.blockId,
      sourceHash: opts.block.sourceHash,
      targetLang: opts.targetLang,
      translatedContent: content,
      expiresAt: opts.expiresAt,
    },
    update: {
      sourceHash: opts.block.sourceHash,
      translatedContent: content,
      expiresAt: opts.expiresAt,
    },
  });
}

async function finalizeJob(
  jobId: string,
  repositoryId: string,
  status: "success" | "failed",
  stats: {
    blocksTranslated: number;
    blocksSkipped: number;
    blocksFailed: number;
    errorMessage?: string | null;
  },
) {
  await prisma.syncJob.update({
    where: { id: jobId },
    data: {
      status,
      blocksTranslated: stats.blocksTranslated,
      blocksSkipped: stats.blocksSkipped,
      blocksFailed: stats.blocksFailed,
      errorMessage: stats.errorMessage ?? null,
      completedAt: new Date(),
    },
  });

  await prisma.repository.update({
    where: { id: repositoryId },
    data: {
      status: status === "success" ? "active" : "error",
      lastSyncedAt: status === "success" ? new Date() : undefined,
    },
  });
}
