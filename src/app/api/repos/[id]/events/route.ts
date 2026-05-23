import { requireApiSession } from "@/lib/api/session";
import { handleRouteError } from "@/lib/api/response";
import { getRepositoryForUser } from "@/lib/tenant";
import { createRepoEventStream, sseHeaders } from "@/lib/sse/stream";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const session = await requireApiSession();
    const { id } = await params;
    await getRepositoryForUser(id, session.user.id);

    const { searchParams } = new URL(req.url);
    const jobId = searchParams.get("jobId");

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
