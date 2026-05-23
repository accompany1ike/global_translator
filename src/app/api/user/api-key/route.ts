import { prisma } from "@/lib/db";
import { encryptSecret } from "@/lib/crypto";
import { requireApiSession } from "@/lib/api/session";
import { jsonData, handleRouteError } from "@/lib/api/response";
import { validationError } from "@/lib/api/errors";

export async function POST(req: Request) {
  try {
    const session = await requireApiSession();
    const body = (await req.json()) as { apiKey?: string };
    if (!body.apiKey?.startsWith("sk-or-")) {
      throw validationError("Invalid OpenRouter API key");
    }
    await prisma.user.update({
      where: { id: session.user.id },
      data: { openrouterApiKeyEncrypted: encryptSecret(body.apiKey) },
    });
    return jsonData({ hasOpenrouterKey: true });
  } catch (e) {
    return handleRouteError(e);
  }
}

export async function DELETE() {
  try {
    const session = await requireApiSession();
    await prisma.user.update({
      where: { id: session.user.id },
      data: { openrouterApiKeyEncrypted: null },
    });
    return jsonData({ hasOpenrouterKey: false });
  } catch (e) {
    return handleRouteError(e);
  }
}
