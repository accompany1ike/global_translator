import { prisma } from "@/lib/db";
import { requireApiSession } from "@/lib/api/session";
import { jsonData, handleRouteError } from "@/lib/api/response";
import { serializeUser } from "@/lib/serializers";
import { getRepoLimit } from "@/lib/quota";

export async function PATCH(req: Request) {
  try {
    const session = await requireApiSession();
    const body = (await req.json()) as {
      openrouterModel?: string;
      notifyEmail?: boolean;
    };
    const user = await prisma.user.update({
      where: { id: session.user.id },
      data: {
        ...(body.openrouterModel !== undefined
          ? { openrouterModel: body.openrouterModel }
          : {}),
        ...(body.notifyEmail !== undefined
          ? { notifyEmail: body.notifyEmail }
          : {}),
      },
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
