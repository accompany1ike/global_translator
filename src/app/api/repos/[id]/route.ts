import { prisma } from "@/lib/db";
import { requireApiSession } from "@/lib/api/session";
import { jsonData, handleRouteError } from "@/lib/api/response";
import { getRepositoryForUser } from "@/lib/tenant";
import { serializeRepo } from "@/lib/serializers";
import { parseRepoConfigYaml } from "@/lib/translation/config";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const session = await requireApiSession();
    const { id } = await params;
    const repo = await getRepositoryForUser(id, session.user.id);

    const [installation, latestJob, blocksCached] = await Promise.all([
      prisma.installation.findUnique({ where: { id: repo.installationId } }),
      prisma.syncJob.findFirst({
        where: { repositoryId: repo.id },
        orderBy: { createdAt: "desc" },
      }),
      prisma.translationBlock.count({ where: { repositoryId: repo.id } }),
    ]);

    const targets = Array.isArray(repo.targetLanguages)
      ? (repo.targetLanguages as string[])
      : [];

    return jsonData(
      serializeRepo(repo, {
        latestJob,
        installation: installation
          ? {
              accountLogin: installation.accountLogin,
              accountType: installation.accountType,
            }
          : undefined,
        stats: {
          blocksCached,
          targetLanguageCount: targets.length,
        },
        configYaml: repo.configYaml
          ? parseRepoConfigYaml(repo.configYaml)
          : null,
      }),
    );
  } catch (e) {
    return handleRouteError(e);
  }
}

export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const session = await requireApiSession();
    const { id } = await params;
    await getRepositoryForUser(id, session.user.id);

    await prisma.repository.delete({ where: { id } });
    return jsonData({ deleted: true });
  } catch (e) {
    return handleRouteError(e);
  }
}
