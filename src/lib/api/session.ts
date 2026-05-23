import { requireSession } from "@/lib/auth";
import { unauthorized } from "@/lib/api/errors";

export async function requireApiSession() {
  const session = await requireSession();
  if (!session?.user?.id) throw unauthorized();
  return session;
}
