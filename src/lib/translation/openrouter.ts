const OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions";

export type TranslateOptions = {
  apiKey: string;
  model: string;
  sourceLang: string;
  targetLang: string;
  text: string;
};

export async function translateText(
  opts: TranslateOptions,
): Promise<string> {
  const system = `You are a technical documentation translator. Translate from ${opts.sourceLang} to ${opts.targetLang}. Preserve Markdown structure, do not translate code blocks, URLs, or badge syntax. Return only the translated text.`;

  let lastError: Error | null = null;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 60_000);
      const res = await fetch(OPENROUTER_URL, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${opts.apiKey}`,
          "Content-Type": "application/json",
          "HTTP-Referer": process.env.AUTH_URL ?? "https://translithub.com",
          "X-Title": "TranslitHub",
        },
        body: JSON.stringify({
          model: opts.model,
          temperature: 0.3,
          messages: [
            { role: "system", content: system },
            { role: "user", content: opts.text },
          ],
        }),
        signal: controller.signal,
      });
      clearTimeout(timeout);

      if (res.status === 429 || res.status >= 500) {
        throw new Error(`OpenRouter ${res.status}`);
      }
      if (!res.ok) {
        const body = await res.text();
        throw new Error(`OpenRouter error ${res.status}: ${body.slice(0, 200)}`);
      }

      const json = (await res.json()) as {
        choices?: { message?: { content?: string } }[];
      };
      const content = json.choices?.[0]?.message?.content?.trim();
      if (!content) throw new Error("Empty translation response");
      return content;
    } catch (e) {
      lastError = e instanceof Error ? e : new Error(String(e));
      const delay = 1000 * 2 ** attempt;
      await new Promise((r) => setTimeout(r, delay));
    }
  }
  throw lastError ?? new Error("Translation failed");
}

export async function resolveOpenRouterKey(
  userId: string,
  plan: string,
  encryptedKey: string | null,
  decrypt: (s: string) => string,
): Promise<string> {
  if (plan === "pro" && process.env.PLATFORM_OPENROUTER_API_KEY) {
    return process.env.PLATFORM_OPENROUTER_API_KEY;
  }
  if (!encryptedKey) {
    throw new Error("OpenRouter API key not configured");
  }
  return decrypt(encryptedKey);
}
