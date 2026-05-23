import { prisma } from "@/lib/db";
import { FREE_REPO_LIMIT } from "@/lib/constants";

export async function canAddRepository(userId: string): Promise<boolean> {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (user?.plan === "pro") return true;
  const count = await prisma.repository.count({
    where: { userId, status: { not: "suspended" } },
  });
  return count < FREE_REPO_LIMIT;
}

export async function getRepoLimit(userId: string): Promise<number | null> {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  return user?.plan === "pro" ? null : FREE_REPO_LIMIT;
}
