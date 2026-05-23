import { prisma } from "@/lib/db";
import { requireApiSession } from "@/lib/api/session";
import { jsonData, handleRouteError } from "@/lib/api/response";
import { getRepositoryForUser } from "@/lib/tenant";
import { serializeJob } from "@/lib/serializers";
import { notFound } from "@/lib/api/errors";
import { enqueueSyncJob } from "@/lib/sync/jobs";

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const session = await requireApiSession();
    const { id } = await params;
    const repo = await getRepositoryForUser(id, session.user.id);
    const body = (await req.json().catch(() => ({}))) as { jobId?: string };

    const failedJob = body.jobId
      ? await prisma.syncJob.findFirst({
          where: { id: body.jobId, repositoryId: repo.id, status: "failed" },
        })
      : await prisma.syncJob.findFirst({
          where: { repositoryId: repo.id, status: "failed" },
          orderBy: { createdAt: "desc" },
        });

    if (!failedJob) throw notFound("No failed job to retry");

    const job = await enqueueSyncJob({
      repositoryId: repo.id,
      userId: session.user.id,
      branch: failedJob.branch,
      commitSha: `${failedJob.commitSha}-retry-${Date.now()}`,
      triggerEvent: "retry",
      fullSync: false,
    });

    return jsonData({ job: serializeJob(job) });
  } catch (e) {
    return handleRouteError(e);
  }
}
