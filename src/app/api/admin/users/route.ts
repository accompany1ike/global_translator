import { prisma } from "@/lib/db";
import { requireApiSession } from "@/lib/api/session";
import { jsonList, handleRouteError } from "@/lib/api/response";
import { forbidden } from "@/lib/api/errors";
import { isAdmin, requireUser } from "@/lib/tenant";

export async function GET(req: Request) {
  try {
    const session = await requireApiSession();
    const admin = await requireUser(session.user.id);
    if (!isAdmin(admin)) throw forbidden();

    const { searchParams } = new URL(req.url);
    const page = Math.max(1, parseInt(searchParams.get("page") ?? "1", 10));
    const pageSize = Math.min(
      50,
      Math.max(1, parseInt(searchParams.get("pageSize") ?? "20", 10)),
    );

    const [total, users] = await Promise.all([
      prisma.user.count(),
      prisma.user.findMany({
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ]);

    const data = await Promise.all(
      users.map(async (u) => ({
        id: u.id,
        githubLogin: u.githubLogin,
        plan: u.plan,
        repoCount: await prisma.repository.count({ where: { userId: u.id } }),
        createdAt: u.createdAt.toISOString(),
      })),
    );

    return jsonList(data, { total, page, pageSize });
  } catch (e) {
    return handleRouteError(e);
  }
}
