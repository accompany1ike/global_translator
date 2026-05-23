import { franc } from "franc-min";
import {
  FRANC_TO_PRESET,
  PRESET_LANGUAGES,
  readmePathForLang,
} from "@/lib/constants";

export function detectLanguageFromContent(content: string): string {
  const code = franc(content, { minLength: 20 });
  if (code && FRANC_TO_PRESET[code]) return FRANC_TO_PRESET[code];
  return "en";
}

export function detectBaselineFromFiles(
  files: string[],
): { baseline: string; path: string } | null {
  const matches: { lang: string; path: string }[] = [];
  for (const f of files) {
    const m = f.match(/^README\.([a-z]{2}(-[A-Z]{2})?)\.md$/);
    if (m && PRESET_LANGUAGES.includes(m[1] as (typeof PRESET_LANGUAGES)[number])) {
      matches.push({ lang: m[1], path: f });
    }
  }
  if (matches.length === 1) {
    return { baseline: matches[0].lang, path: matches[0].path };
  }
  return null;
}

export function baselinePathForLang(lang: string): string {
  return readmePathForLang(lang);
}
