import { prisma } from "@/lib/db";
import { requireApiSession } from "@/lib/api/session";
import { jsonData, handleRouteError } from "@/lib/api/response";
import { forbidden, validationError } from "@/lib/api/errors";
import { isAdmin, requireUser } from "@/lib/tenant";
import type { UserPlan } from "@prisma/client";

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const session = await requireApiSession();
    const admin = await requireUser(session.user.id);
    if (!isAdmin(admin)) throw forbidden();

    const { id } = await params;
    const body = (await req.json()) as { plan?: UserPlan };
    if (body.plan !== "free" && body.plan !== "pro") {
      throw validationError("plan must be free or pro");
    }

    const user = await prisma.user.update({
      where: { id },
      data: { plan: body.plan },
    });

    return jsonData({ id: user.id, plan: user.plan });
  } catch (e) {
    return handleRouteError(e);
  }
}
