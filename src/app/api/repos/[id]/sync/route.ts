import { requireApiSession } from "@/lib/api/session";
import { jsonData, handleRouteError } from "@/lib/api/response";
import { getRepositoryForUser } from "@/lib/tenant";
import { serializeJob } from "@/lib/serializers";
import { validationError } from "@/lib/api/errors";
import { enqueueSyncJob } from "@/lib/sync/jobs";
import { prisma } from "@/lib/db";
import { getInstallationOctokit } from "@/lib/github/app";
import { getDefaultBranch } from "@/lib/github/content";

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const session = await requireApiSession();
    const { id } = await params;
    const repo = await getRepositoryForUser(id, session.user.id);

    const user = await prisma.user.findUniqueOrThrow({
      where: { id: session.user.id },
    });
    if (user.plan === "free" && !user.openrouterApiKeyEncrypted) {
      throw validationError("OpenRouter API key required");
    }

    const body = (await req.json().catch(() => ({}))) as {
      fullSync?: boolean;
      branch?: string;
    };

    const [owner, name] = repo.fullName.split("/");
    const octokit = await getInstallationOctokit(repo.githubInstallationId);
    const branch =
      body.branch ?? (await getDefaultBranch(octokit, owner, name));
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
      triggerEvent: "manual",
      fullSync: body.fullSync ?? false,
    });

    return jsonData({ job: serializeJob(job) });
  } catch (e) {
    return handleRouteError(e);
  }
}
