import { createAppAuth } from "@octokit/auth-app";
import { Octokit } from "@octokit/rest";

function getPrivateKey(): string {
  const raw = process.env.GITHUB_APP_PRIVATE_KEY ?? "";
  return raw.includes("\\n") ? raw.replace(/\\n/g, "\n") : raw;
}

function appAuth(installationId?: number) {
  return createAppAuth({
    appId: process.env.GITHUB_APP_ID!,
    privateKey: getPrivateKey(),
    ...(installationId ? { installationId } : {}),
  });
}

export function createAppOctokit() {
  return new Octokit({ auth: appAuth() });
}

export function getInstallationOctokit(installationId: number) {
  return new Octokit({ auth: appAuth(installationId) });
}
