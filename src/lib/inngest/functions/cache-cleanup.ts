import { inngest } from "@/lib/inngest/client";
import { prisma } from "@/lib/db";

export const cacheCleanup = inngest.createFunction(
  { id: "cache-cleanup" },
  { cron: "0 0 * * *" },
  async () => {
    await prisma.translationBlock.deleteMany({
      where: { expiresAt: { lt: new Date() } },
    });
  },
);
