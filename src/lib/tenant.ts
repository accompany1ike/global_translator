import { prisma } from "@/lib/db";
import { notFound, tenantMismatch } from "@/lib/api/errors";
import type { Repository, User } from "@prisma/client";

export async function getRepositoryForUser(
  repoId: string,
  userId: string,
): Promise<Repository> {
  const repo = await prisma.repository.findFirst({
    where: { id: repoId, userId },
  });
  if (!repo) throw tenantMismatch();
  return repo;
}

export async function requireUser(userId: string): Promise<User> {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) throw notFound("User not found");
  return user;
}

export function isAdmin(user: User): boolean {
  if (user.role === "admin") return true;
  const ids = process.env.ADMIN_GITHUB_IDS?.split(",").map((s) => s.trim()) ?? [];
  return ids.includes(String(user.githubId));
}
