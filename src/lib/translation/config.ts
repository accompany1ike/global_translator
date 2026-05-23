import { parse as parseYaml } from "yaml";
import {
  DEFAULT_OPENROUTER_MODEL,
  PRESET_LANGUAGES,
  targetLanguagesForBaseline,
} from "@/lib/constants";

export type RepoConfig = {
  baselineLanguage?: string;
  targetLanguages?: string[];
  openrouterModel?: string;
  splitDepth?: number;
  excludeBranches?: string[];
  navbar?: { enabled?: boolean; position?: "top" | "marker" };
  commit?: { message?: string };
};

const CONFIG_FILES = [".translithub.yml", ".global_github.yml"];

export function parseRepoConfigYaml(raw: string | null): RepoConfig {
  if (!raw) return {};
  try {
    return (parseYaml(raw) as RepoConfig) ?? {};
  } catch {
    return {};
  }
}

export async function loadRepoConfigFromGithub(
  getFile: (path: string) => Promise<string | null>,
): Promise<{ config: RepoConfig; raw: string | null }> {
  for (const path of CONFIG_FILES) {
    const content = await getFile(path);
    if (content) return { config: parseRepoConfigYaml(content), raw: content };
  }
  return { config: {}, raw: null };
}

export function mergeRepoSettings(
  dbBaseline: string | null,
  dbTargets: string[],
  dbModel: string | null,
  fileConfig: RepoConfig,
  userDefaultModel: string,
): {
  baselineLanguage: string;
  targetLanguages: string[];
  openrouterModel: string;
  commitMessage: string;
  navbarEnabled: boolean;
  excludeBranches: string[];
} {
  const baseline =
    fileConfig.baselineLanguage ?? dbBaseline ?? "en";
  const targets =
    fileConfig.targetLanguages ??
    (dbTargets.length ? dbTargets : targetLanguagesForBaseline(baseline));
  const filtered = targets.filter(
    (l) => PRESET_LANGUAGES.includes(l as (typeof PRESET_LANGUAGES)[number]) && l !== baseline,
  );
  return {
    baselineLanguage: baseline,
    targetLanguages: filtered.length ? filtered : targetLanguagesForBaseline(baseline),
    openrouterModel:
      fileConfig.openrouterModel ?? dbModel ?? userDefaultModel ?? DEFAULT_OPENROUTER_MODEL,
    commitMessage:
      fileConfig.commit?.message ??
      `docs(i18n): sync README translations [translithub]`,
    navbarEnabled: fileConfig.navbar?.enabled !== false,
    excludeBranches: fileConfig.excludeBranches ?? [],
  };
}

export function isBranchExcluded(branch: string, patterns: string[]): boolean {
  return patterns.some((p) => {
    if (p.endsWith("/**")) {
      const prefix = p.slice(0, -3);
      return branch.startsWith(prefix);
    }
    return branch === p;
  });
}
