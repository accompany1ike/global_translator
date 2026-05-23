import { inngest } from "@/lib/inngest/client";
import { runTranslationPipeline } from "@/lib/sync/pipeline";
import { prisma } from "@/lib/db";
import { sendSyncErrorEmail } from "@/lib/email";

export const syncTranslation = inngest.createFunction(
  {
    id: "sync-translation",
    retries: 3,
    concurrency: { limit: 5, key: "event.data.repositoryId" },
  },
  { event: "translation/sync" },
  async ({ event, step }) => {
    const { userId, repositoryId, jobId, branch, fullSync } = event.data as {
      userId: string;
      repositoryId: string;
      jobId: string;
      branch: string;
      commitSha: string;
      fullSync: boolean;
    };

    try {
      await step.run("translate", () =>
        runTranslationPipeline({
          userId,
          repositoryId,
          jobId,
          branch,
          fullSync,
        }),
      );
    } catch (err) {
      const message = err instanceof Error ? err.message : "Sync failed";
      await prisma.syncJob.update({
        where: { id: jobId },
        data: {
          status: "failed",
          errorMessage: message,
          completedAt: new Date(),
        },
      });
      await prisma.repository.update({
        where: { id: repositoryId },
        data: { status: "error" },
      });

      const repo = await prisma.repository.findUnique({
        where: { id: repositoryId },
        include: { user: true },
      });
      if (repo?.user.email && repo.user.notifyEmail) {
        await sendSyncErrorEmail({
          to: repo.user.email,
          repoFullName: repo.fullName,
          branch,
          errorMessage: message,
          jobId,
        });
      }
      throw err;
    }
  },
);
