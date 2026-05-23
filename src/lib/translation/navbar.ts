import { readmePathForLang } from "@/lib/constants";

const NAV_START = "<!-- translithub:lang-nav-start -->";
const NAV_END = "<!-- translithub:lang-nav-end -->";

const LANG_LABELS: Record<string, string> = {
  en: "English",
  "zh-CN": "简体中文",
  "zh-TW": "繁體中文",
  ja: "日本語",
  ko: "한국어",
  es: "Español",
  de: "Deutsch",
  pt: "Português",
};

export function buildLangNav(
  baseline: string,
  targets: string[],
): string {
  const langs = [baseline, ...targets.filter((t) => t !== baseline)];
  const links = langs.map((lang) => {
    const label = LANG_LABELS[lang] ?? lang;
    const path = readmePathForLang(lang);
    return `[${label}](${path})`;
  });
  return `${NAV_START}\n**Read in other languages / 其他语言:** ${links.join(" | ")}\n${NAV_END}`;
}

export function injectNavbar(
  content: string,
  baseline: string,
  targets: string[],
): string {
  const nav = buildLangNav(baseline, targets);
  const startIdx = content.indexOf(NAV_START);
  const endIdx = content.indexOf(NAV_END);
  if (startIdx !== -1 && endIdx !== -1) {
    const after = endIdx + NAV_END.length;
    return content.slice(0, startIdx) + nav + content.slice(after);
  }
  return `${nav}\n\n${content}`;
}
