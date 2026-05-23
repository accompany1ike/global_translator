import { prisma } from "@/lib/db";
import { requireApiSession } from "@/lib/api/session";
import { jsonList, handleRouteError } from "@/lib/api/response";
import { getRepositoryForUser } from "@/lib/tenant";
import { serializeJob } from "@/lib/serializers";
import type { SyncJobStatus } from "@prisma/client";

export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const session = await requireApiSession();
    const { id } = await params;
    await getRepositoryForUser(id, session.user.id);

    const { searchParams } = new URL(req.url);
    const page = Math.max(1, parseInt(searchParams.get("page") ?? "1", 10));
    const pageSize = Math.min(
      50,
      Math.max(1, parseInt(searchParams.get("pageSize") ?? "20", 10)),
    );
    const status = searchParams.get("status") as SyncJobStatus | null;

    const where = {
      repositoryId: id,
      ...(status ? { status } : {}),
    };

    const [total, jobs] = await Promise.all([
      prisma.syncJob.count({ where }),
      prisma.syncJob.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ]);

    return jsonList(jobs.map(serializeJob), { total, page, pageSize });
  } catch (e) {
    return handleRouteError(e);
  }
}
