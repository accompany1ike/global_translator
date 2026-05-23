import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getWebhooks, shouldProcessPush } from "@/lib/github/webhooks";
import {
  emitInstallationEvent,
  emitPushEvent,
  recordWebhookDelivery,
} from "@/lib/github/installation-sync";
import type { PushEvent } from "@/lib/github/webhooks";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  const body = await req.text();
  const id = req.headers.get("x-github-delivery") ?? "";
  const name = req.headers.get("x-github-event") ?? "";
  const sig = req.headers.get("x-hub-signature-256") ?? "";

  try {
    await getWebhooks().verify(body, sig);
  } catch {
    return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
  }

  if (id) {
    const isNew = await recordWebhookDelivery(id, name);
    if (!isNew) {
      return NextResponse.json({ ok: true, duplicate: true }, { status: 202 });
    }
  }

  const payload = JSON.parse(body) as Record<string, unknown>;

  if (name === "installation" || name === "installation_repositories") {
    await emitInstallationEvent(payload);
    return NextResponse.json({ ok: true }, { status: 202 });
  }

  if (name === "push") {
    const push = payload as unknown as PushEvent;
    if (!shouldProcessPush(push)) {
      return NextResponse.json({ ok: true, skipped: true }, { status: 202 });
    }

    const installationId = push.installation?.id;
    const repoGithubId = push.repository?.id;
    if (!installationId || !repoGithubId) {
      return NextResponse.json({ ok: true }, { status: 202 });
    }

    const repo = await prisma.repository.findFirst({
      where: {
        githubRepoId: repoGithubId,
        githubInstallationId: installationId,
      },
    });

    if (repo && repo.status === "active") {
      await emitPushEvent({
        repositoryId: repo.id,
        userId: repo.userId,
        branch: push.ref.replace("refs/heads/", ""),
        commitSha: push.after,
      });
    }

    return NextResponse.json({ ok: true }, { status: 202 });
  }

  return NextResponse.json({ ok: true }, { status: 202 });
}
