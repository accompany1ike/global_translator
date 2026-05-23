import type { Octokit } from "@octokit/rest";

export async function getFileContent(
  octokit: Octokit,
  owner: string,
  repo: string,
  path: string,
  ref?: string,
): Promise<{ content: string; sha: string } | null> {
  try {
    const { data } = await octokit.repos.getContent({
      owner,
      repo,
      path,
      ref,
    });
    if (Array.isArray(data) || data.type !== "file" || !("content" in data)) {
      return null;
    }
    const content = Buffer.from(data.content, "base64").toString("utf8");
    return { content, sha: data.sha };
  } catch (e: unknown) {
    const status = (e as { status?: number })?.status;
    if (status === 404) return null;
    throw e;
  }
}

export async function getDefaultBranch(
  octokit: Octokit,
  owner: string,
  repo: string,
): Promise<string> {
  const { data } = await octokit.repos.get({ owner, repo });
  return data.default_branch;
}

export async function listReadmeFiles(
  octokit: Octokit,
  owner: string,
  repo: string,
  ref: string,
): Promise<string[]> {
  const { data } = await octokit.repos.getContent({
    owner,
    repo,
    path: "",
    ref,
  });
  if (!Array.isArray(data)) return [];
  return data
    .filter((f) => f.type === "file" && f.name && /^README/.test(f.name))
    .map((f) => f.name!);
}
