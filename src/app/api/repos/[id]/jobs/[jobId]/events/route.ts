import { requireApiSession } from "@/lib/api/session";
import { handleRouteError } from "@/lib/api/response";
import { getRepositoryForUser } from "@/lib/tenant";
import { notFound } from "@/lib/api/errors";
import { prisma } from "@/lib/db";
import { createRepoEventStream, sseHeaders } from "@/lib/sse/stream";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string; jobId: string }> },
) {
  try {
    const session = await requireApiSession();
    const { id, jobId } = await params;
    await getRepositoryForUser(id, session.user.id);

    const job = await prisma.syncJob.findFirst({
      where: { id: jobId, repositoryId: id },
    });
    if (!job) throw notFound("Job not found");

    const stream = createRepoEventStream({
      repositoryId: id,
      userId: session.user.id,
      jobId,
      signal: req.signal,
    });

    return new Response(stream, { headers: sseHeaders });
  } catch (e) {
    return handleRouteError(e);
  }
}
