import { prisma } from "@/lib/db";
import { requireApiSession } from "@/lib/api/session";
import { jsonData, handleRouteError } from "@/lib/api/response";
import { getRepositoryForUser } from "@/lib/tenant";
import { serializeRepo, serializeJob } from "@/lib/serializers";
import { validationError } from "@/lib/api/errors";
import { targetLanguagesForBaseline } from "@/lib/constants";
import { enqueueSyncJob } from "@/lib/sync/jobs";
import { getInstallationOctokit } from "@/lib/github/app";
import { getDefaultBranch } from "@/lib/github/content";

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const session = await requireApiSession();
    const { id } = await params;
    let repo = await getRepositoryForUser(id, session.user.id);

    const user = await prisma.user.findUniqueOrThrow({
      where: { id: session.user.id },
    });
    if (user.plan === "free" && !user.openrouterApiKeyEncrypted) {
      throw validationError("OpenRouter API key required for free plan");
    }

    const body = (await req.json().catch(() => ({}))) as {
      baselineLanguage?: string;
      targetLanguages?: string[];
      openrouterModel?: string;
    };

    const baseline = body.baselineLanguage ?? repo.baselineLanguage ?? "en";
    const targets =
      body.targetLanguages ??
      (Array.isArray(repo.targetLanguages) && repo.targetLanguages.length
        ? (repo.targetLanguages as string[])
        : targetLanguagesForBaseline(baseline));

    repo = await prisma.repository.update({
      where: { id: repo.id },
      data: {
        baselineLanguage: baseline,
        baselineFilePath: `README.${baseline}.md`,
        targetLanguages: targets,
        openrouterModel: body.openrouterModel ?? repo.openrouterModel,
        status: "active",
        confirmedAt: new Date(),
      },
    });

    const [owner, name] = repo.fullName.split("/");
    const octokit = await getInstallationOctokit(repo.githubInstallationId);
    const branch = await getDefaultBranch(octokit, owner, name);
    const { data: ref } = await octokit.git.getRef({
      owner,
      repo: name,
      ref: `heads/${branch}`,
    });

    const job = await enqueueSyncJob({
      repositoryId: repo.id,
      userId: session.user.id,
      branch,
      commitSha: ref.object.sha,
      triggerEvent: "confirm",
      fullSync: true,
    });

    return jsonData({
      repository: serializeRepo(repo),
      job: serializeJob(job),
    });
  } catch (e) {
    return handleRouteError(e);
  }
}
