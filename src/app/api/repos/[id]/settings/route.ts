import { prisma } from "@/lib/db";
import { requireApiSession } from "@/lib/api/session";
import { jsonData, handleRouteError } from "@/lib/api/response";
import { getRepositoryForUser } from "@/lib/tenant";
import { serializeRepo } from "@/lib/serializers";

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const session = await requireApiSession();
    const { id } = await params;
    await getRepositoryForUser(id, session.user.id);
    const body = (await req.json()) as {
      baselineLanguage?: string;
      targetLanguages?: string[];
      openrouterModel?: string;
    };

    const repo = await prisma.repository.update({
      where: { id },
      data: {
        ...(body.baselineLanguage
          ? {
              baselineLanguage: body.baselineLanguage,
              baselineFilePath: `README.${body.baselineLanguage}.md`,
            }
          : {}),
        ...(body.targetLanguages
          ? { targetLanguages: body.targetLanguages }
          : {}),
        ...(body.openrouterModel
          ? { openrouterModel: body.openrouterModel }
          : {}),
      },
    });

    return jsonData(serializeRepo(repo));
  } catch (e) {
    return handleRouteError(e);
  }
}
