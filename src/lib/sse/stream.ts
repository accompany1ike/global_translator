import { prisma } from "@/lib/db";
import { serializeJob, serializeRepoEvent } from "@/lib/serializers";
import type { Repository, SyncJob } from "@prisma/client";

const POLL_MS = 2000;
const PING_MS = 15000;
const MAX_DURATION_MS = 55_000;

function sseEncode(event: string, data: unknown): string {
  return `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
}

export function createRepoEventStream(opts: {
  repositoryId: string;
  userId: string;
  jobId?: string | null;
  signal: AbortSignal;
}): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  let lastRepoKey = "";
  let lastJobKey = "";
  const started = Date.now();

  return new ReadableStream({
    async start(controller) {
      const pingTimer = setInterval(() => {
        if (opts.signal.aborted) return;
        controller.enqueue(
          encoder.encode(sseEncode("ping", { ts: Date.now() })),
        );
      }, PING_MS);

      try {
        while (!opts.signal.aborted && Date.now() - started < MAX_DURATION_MS) {
          const repo = await prisma.repository.findFirst({
            where: { id: opts.repositoryId, userId: opts.userId },
          });
          if (!repo) {
            controller.close();
            break;
          }

          const repoKey = `${repo.status}:${repo.lastSyncedAt?.toISOString() ?? ""}`;
          if (repoKey !== lastRepoKey) {
            controller.enqueue(
              encoder.encode(
                sseEncode("repository.updated", serializeRepoEvent(repo)),
              ),
            );
            lastRepoKey = repoKey;
          }

          const job = await resolveJob(repo, opts.jobId);
          if (job) {
            const jobPayload = serializeJob(job);
            const jobKey = JSON.stringify(jobPayload);
            if (jobKey !== lastJobKey) {
              controller.enqueue(
                encoder.encode(sseEncode("job.updated", jobPayload)),
              );
              lastJobKey = jobKey;
            }

            if (job.status === "success" || job.status === "failed") {
              controller.enqueue(
                encoder.encode(sseEncode("job.completed", jobPayload)),
              );
              break;
            }
          }

          await sleep(POLL_MS);
        }
      } finally {
        clearInterval(pingTimer);
        controller.close();
      }
    },
  });
}

async function resolveJob(
  repo: Repository,
  jobId?: string | null,
): Promise<SyncJob | null> {
  if (jobId) {
    return prisma.syncJob.findFirst({
      where: { id: jobId, repositoryId: repo.id },
    });
  }
  return prisma.syncJob.findFirst({
    where: { repositoryId: repo.id },
    orderBy: { createdAt: "desc" },
  });
}

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

export const sseHeaders = {
  "Content-Type": "text/event-stream",
  "Cache-Control": "no-cache, no-transform",
  Connection: "keep-alive",
};
