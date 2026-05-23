import { prisma } from "@/lib/db";
import { requireApiSession } from "@/lib/api/session";
import { jsonData, handleRouteError } from "@/lib/api/response";
import { serializeUser } from "@/lib/serializers";
import { getRepoLimit } from "@/lib/quota";

export async function GET() {
  try {
    const session = await requireApiSession();
    const user = await prisma.user.findUniqueOrThrow({
      where: { id: session.user.id },
    });
    const repoCount = await prisma.repository.count({
      where: { userId: user.id, status: { not: "suspended" } },
    });
    const repoLimit = await getRepoLimit(user.id);
    return jsonData(serializeUser(user, { repoCount, repoLimit }));
  } catch (e) {
    return handleRouteError(e);
  }
}
