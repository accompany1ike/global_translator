const APP_SLUG = process.env.GITHUB_APP_SLUG ?? "translithub";

export function buildInstallUrl(state: string): string {
  const params = new URLSearchParams({ state });
  return `https://github.com/apps/${APP_SLUG}/installations/new?${params}`;
}
