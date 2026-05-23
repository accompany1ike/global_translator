import "next-auth";

declare module "next-auth" {
  interface Session {
    user: {
      id: string;
      githubId: number;
      role: string;
      name?: string | null;
      email?: string | null;
      image?: string | null;
    };
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    userId?: string;
    githubId?: number;
    role?: string;
  }
}
