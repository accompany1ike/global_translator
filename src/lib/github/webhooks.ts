import { Webhooks } from "@octokit/webhooks";
import { README_FILE_REGEX, TRANSLITHUB_TAG } from "@/lib/constants";

export type PushEvent = {
  ref: string;
  after: string;
  installation?: { id: number };
  repository?: { id: number };
  head_commit?: {
    message?: string;
    added?: string[];
    modified?: string[];
    removed?: string[];
  } | null;
};

let webhooks: Webhooks | null = null;

export function getWebhooks(): Webhooks {
  if (!webhooks) {
    webhooks = new Webhooks({ secret: process.env.GITHUB_WEBHOOK_SECRET! });
  }
  return webhooks;
}

export function shouldProcessPush(payload: PushEvent): boolean {
  const commit = payload.head_commit;
  if (!commit) return false;
  if (commit.message?.includes(TRANSLITHUB_TAG)) return false;
  const files = [
    ...(commit.added ?? []),
    ...(commit.modified ?? []),
    ...(commit.removed ?? []),
  ];
  return files.some((f) => README_FILE_REGEX.test(f));
}
