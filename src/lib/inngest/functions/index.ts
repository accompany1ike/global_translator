import { syncTranslation } from "./sync-translation";
import { handleInstallation } from "./handle-installation";
import { handlePush } from "./handle-push";
import { cacheCleanup } from "./cache-cleanup";

export const inngestFunctions = [
  syncTranslation,
  handleInstallation,
  handlePush,
  cacheCleanup,
];
