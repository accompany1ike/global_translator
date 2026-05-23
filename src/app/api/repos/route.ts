import { prisma } from "@/lib/db";
import { requireApiSession } from "@/lib/api/session";
import { jsonList, handleRouteError } from "@/lib/api/response";
import { serializeRepo } from "@/lib/serializers";
import type { RepositoryStatus } from "@prisma/client";

export async function GET(req: Request) {
  try {
    const session = await requireApiSession();
    const { searchParams } = new URL(req.url);
    const page = Math.max(1, parseInt(searchParams.get("page") ?? "1", 10));
    const pageSize = Math.min(
      50,
      Math.max(1, parseInt(searchParams.get("pageSize") ?? "20", 10)),
    );
    const status = searchParams.get("status") as RepositoryStatus | null;

    const where = {
      userId: session.user.id,
      ...(status ? { status } : {}),
    };

    const [total, repos] = await Promise.all([
      prisma.repository.count({ where }),
      prisma.repository.findMany({
        where,
        orderBy: { updatedAt: "desc" },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ]);

    const withJobs = await Promise.all(
      repos.map(async (repo) => {
        const latestJob = await prisma.syncJob.findFirst({
          where: { repositoryId: repo.id },
          orderBy: { createdAt: "desc" },
        });
        return serializeRepo(repo, { latestJob });
      }),
    );

    return jsonList(withJobs, { total, page, pageSize });
  } catch (e) {
    return handleRouteError(e);
  }
}
