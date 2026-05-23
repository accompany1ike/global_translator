import type { Octokit } from "@octokit/rest";
import { TRANSLITHUB_TAG } from "@/lib/constants";

export type FileChange = {
  path: string;
  content: string;
};

export async function commitFiles(
  octokit: Octokit,
  owner: string,
  repo: string,
  branch: string,
  message: string,
  files: FileChange[],
): Promise<string> {
  const { data: refData } = await octokit.git.getRef({
    owner,
    repo,
    ref: `heads/${branch}`,
  });
  const baseSha = refData.object.sha;

  const { data: baseCommit } = await octokit.git.getCommit({
    owner,
    repo,
    commit_sha: baseSha,
  });

  const treeItems: { path: string; mode: "100644"; type: "blob"; sha: string }[] =
    [];

  for (const file of files) {
    const { data: blob } = await octokit.git.createBlob({
      owner,
      repo,
      content: file.content,
      encoding: "utf-8",
    });
    treeItems.push({
      path: file.path,
      mode: "100644",
      type: "blob",
      sha: blob.sha,
    });
  }

  const { data: tree } = await octokit.git.createTree({
    owner,
    repo,
    base_tree: baseCommit.tree.sha,
    tree: treeItems,
  });

  const fullMessage = message.includes(TRANSLITHUB_TAG)
    ? message
    : `${message} ${TRANSLITHUB_TAG}`;

  const { data: commit } = await octokit.git.createCommit({
    owner,
    repo,
    message: fullMessage,
    tree: tree.sha,
    parents: [baseSha],
  });

  await octokit.git.updateRef({
    owner,
    repo,
    ref: `heads/${branch}`,
    sha: commit.sha,
  });

  return commit.sha;
}
