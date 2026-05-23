import NextAuth from "next-auth";
import GitHub from "next-auth/providers/github";
import { prisma } from "@/lib/db";

function adminGithubIds(): number[] {
  return (process.env.ADMIN_GITHUB_IDS ?? "")
    .split(",")
    .map((s) => parseInt(s.trim(), 10))
    .filter((n) => !Number.isNaN(n));
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  trustHost: true,
  providers: [
    GitHub({
      clientId: process.env.GITHUB_APP_CLIENT_ID!,
      clientSecret: process.env.GITHUB_APP_CLIENT_SECRET!,
    }),
  ],
  callbacks: {
    async signIn({ profile }) {
      const gh = profile as {
        id?: string | number;
        login?: string;
        email?: string | null;
        avatar_url?: string | null;
      } | null;
      if (!gh?.id) return false;
      const githubId = Number(gh.id);
      const isAdmin = adminGithubIds().includes(githubId);
      await prisma.user.upsert({
        where: { githubId },
        create: {
          githubId,
          githubLogin: gh.login ?? String(githubId),
          email: gh.email ?? null,
          avatarUrl: gh.avatar_url ?? null,
          role: isAdmin ? "admin" : "user",
        },
        update: {
          githubLogin: gh.login ?? undefined,
          email: gh.email ?? undefined,
          avatarUrl: gh.avatar_url ?? undefined,
          ...(isAdmin ? { role: "admin" } : {}),
        },
      });
      return true;
    },
    async jwt({ token, profile }) {
      if (profile?.id) {
        const user = await prisma.user.findUnique({
          where: { githubId: Number(profile.id) },
        });
        if (user) {
          token.userId = user.id;
          token.githubId = user.githubId;
          token.role = user.role;
        }
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user && token.userId) {
        session.user.id = token.userId as string;
        session.user.githubId = token.githubId as number;
        session.user.role = token.role as string;
      }
      return session;
    },
  },
});

export async function requireSession() {
  const session = await auth();
  if (!session?.user?.id) return null;
  return session;
}
