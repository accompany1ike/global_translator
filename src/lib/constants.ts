export const PRESET_LANGUAGES = [
  "en",
  "zh-CN",
  "zh-TW",
  "ja",
  "ko",
  "es",
  "de",
  "pt",
] as const;

export type PresetLanguage = (typeof PRESET_LANGUAGES)[number];

export const FREE_REPO_LIMIT = 5;

export const DEFAULT_OPENROUTER_MODEL = "openai/gpt-4o-mini";

export const CACHE_TTL_DAYS = 20;

export const TRANSLITHUB_TAG = "[translithub]";

export const README_FILE_REGEX = /^README(\.[a-z]{2}(-[A-Z]{2})?)?\.md$/;

export const FRANC_TO_PRESET: Record<string, PresetLanguage> = {
  cmn: "zh-CN",
  zho: "zh-CN",
  eng: "en",
  jpn: "ja",
  kor: "ko",
  spa: "es",
  deu: "de",
  por: "pt",
};

export function targetLanguagesForBaseline(baseline: string): string[] {
  return PRESET_LANGUAGES.filter((l) => l !== baseline);
}

export function readmePathForLang(lang: string): string {
  return `README.${lang}.md`;
}
