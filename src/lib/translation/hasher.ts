import { createHash } from "crypto";

export function normalizeBlockContent(content: string): string {
  return content.replace(/\r\n/g, "\n").trim();
}

export function hashBlock(headingPath: string, content: string): string {
  const normalized = normalizeBlockContent(content);
  return createHash("sha256")
    .update(`${headingPath}\n${normalized}`)
    .digest("hex");
}

export function blockIdFromHeading(headingPath: string): string {
  return createHash("sha256").update(headingPath).digest("hex").slice(0, 16);
}
