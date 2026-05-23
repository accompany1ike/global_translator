import { prisma } from "@/lib/db";
import { inngest } from "@/lib/inngest/client";

export async function recordWebhookDelivery(
  deliveryId: string,
  event: string,
): Promise<boolean> {
  try {
    await prisma.webhookDelivery.create({
      data: { deliveryId, event },
    });
    return true;
  } catch {
    return false;
  }
}

export async function emitInstallationEvent(payload: unknown) {
  await inngest.send({
    name: "github/installation",
    data: { payload },
  });
}

export async function emitPushEvent(data: {
  repositoryId: string;
  userId: string;
  branch: string;
  commitSha: string;
}) {
  await inngest.send({
    name: "github/push",
    data,
  });
}
