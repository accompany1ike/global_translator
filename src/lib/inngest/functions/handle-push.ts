import { inngest } from "@/lib/inngest/client";
import { prisma } from "@/lib/db";
import { enqueueSyncJob } from "@/lib/sync/jobs";

export const handlePush = inngest.createFunction(
  { id: "handle-push" },
  { event: "github/push" },
  async ({ event }) => {
    const { repositoryId, userId, branch, commitSha } = event.data as {
      repositoryId: string;
      userId: string;
      branch: string;
      commitSha: string;
    };

    const repo = await prisma.repository.findFirst({
      where: { id: repositoryId, userId },
    });
    if (!repo || repo.status === "pending_confirm" || repo.status === "suspended") {
      return;
    }

    await enqueueSyncJob({
      repositoryId,
      userId,
      branch,
      commitSha,
      triggerEvent: "push",
      fullSync: false,
    });
  },
);
