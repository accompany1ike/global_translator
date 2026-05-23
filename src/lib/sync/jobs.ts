import { prisma } from "@/lib/db";
import { duplicateJob, repoSyncing } from "@/lib/api/errors";
import { inngest } from "@/lib/inngest/client";

export async function enqueueSyncJob(opts: {
  repositoryId: string;
  userId: string;
  branch: string;
  commitSha: string;
  triggerEvent: string;
  fullSync: boolean;
}) {
  const repo = await prisma.repository.findFirst({
    where: { id: opts.repositoryId, userId: opts.userId },
  });
  if (!repo) throw new Error("Repository not found");
  if (repo.status === "syncing") throw repoSyncing();

  let job;
  try {
    job = await prisma.syncJob.create({
      data: {
        repositoryId: opts.repositoryId,
        branch: opts.branch,
        commitSha: opts.commitSha,
        triggerEvent: opts.triggerEvent,
        status: "pending",
      },
    });
  } catch {
    throw duplicateJob();
  }

  await prisma.repository.update({
    where: { id: opts.repositoryId },
    data: { status: "syncing" },
  });

  await inngest.send({
    name: "translation/sync",
    data: {
      userId: opts.userId,
      repositoryId: opts.repositoryId,
      jobId: job.id,
      branch: opts.branch,
      commitSha: opts.commitSha,
      fullSync: opts.fullSync,
    },
  });

  return job;
}
