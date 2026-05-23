import { encryptInstallState } from "@/lib/crypto";
import { buildInstallUrl } from "@/lib/github/install-url";
import { requireApiSession } from "@/lib/api/session";
import { jsonData, handleRouteError } from "@/lib/api/response";

export async function GET() {
  try {
    const session = await requireApiSession();
    const state = encryptInstallState(session.user.id);
    return jsonData({ url: buildInstallUrl(state) });
  } catch (e) {
    return handleRouteError(e);
  }
}
