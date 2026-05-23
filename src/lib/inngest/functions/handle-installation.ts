import { inngest } from "@/lib/inngest/client";
import { prisma } from "@/lib/db";
import { canAddRepository } from "@/lib/quota";
import { FREE_REPO_LIMIT, targetLanguagesForBaseline } from "@/lib/constants";
import { detectBaselineFromFiles } from "@/lib/translation/baseline";
import { getInstallationOctokit } from "@/lib/github/app";
import { listReadmeFiles } from "@/lib/github/content";

export const handleInstallation = inngest.createFunction(
  { id: "handle-installation" },
  { event: "github/installation" },
  async ({ event }) => {
    const payload = event.data.payload as {
      action: string;
      installation: {
        id: number;
        account: { login: string; id: number; type: string };
      };
      repositories?: { id: number; full_name: string }[];
      sender: { id: number };
    };

    const action = payload.action;
    const installationId = payload.installation.id;

    if (action === "deleted") {
      await prisma.installation.deleteMany({
        where: { githubInstallationId: installationId },
      });
      return;
    }

    const user = await prisma.user.findUnique({
      where: { githubId: payload.sender.id },
    });
    if (!user) return;

    const accountType =
      payload.installation.account.type === "Organization"
        ? "Organization"
        : "User";

    const installation = await prisma.installation.upsert({
      where: { githubInstallationId: installationId },
      create: {
        githubInstallationId: installationId,
        userId: user.id,
        accountType,
        accountLogin: payload.installation.account.login,
        accountId: payload.installation.account.id,
      },
      update: { userId: user.id },
    });

    const repos = payload.repositories ?? [];
    const allowed = await canAddRepository(user.id);
    let added = await prisma.repository.count({
      where: { userId: user.id, status: { not: "suspended" } },
    });
    const limit = FREE_REPO_LIMIT;

    const octokit = await getInstallationOctokit(installationId);

    for (const r of repos) {
      const overLimit = !allowed && added >= limit;
      const [owner, name] = r.full_name.split("/");
      const branch = (
        await octokit.repos.get({ owner, repo: name })
      ).data.default_branch;
      const files = await listReadmeFiles(octokit, owner, name, branch);
      const detected = detectBaselineFromFiles(files);
      const baseline = detected?.baseline ?? null;

      await prisma.repository.upsert({
        where: {
          githubRepoId_githubInstallationId: {
            githubRepoId: r.id,
            githubInstallationId: installationId,
          },
        },
        create: {
          userId: user.id,
          installationId: installation.id,
          githubRepoId: r.id,
          fullName: r.full_name,
          githubInstallationId: installationId,
          baselineLanguage: baseline,
          baselineFilePath: detected?.path ?? "README.md",
          targetLanguages: baseline
            ? targetLanguagesForBaseline(baseline)
            : [],
          status: overLimit ? "suspended" : "pending_confirm",
        },
        update: {
          installationId: installation.id,
          fullName: r.full_name,
          ...(overLimit ? { status: "suspended" } : {}),
        },
      });
      if (!overLimit) added++;
    }
  },
);
