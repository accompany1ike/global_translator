import { remark } from "remark";
import remarkParse from "remark-parse";
import remarkStringify from "remark-stringify";
import { toString } from "mdast-util-to-string";
import { blockIdFromHeading, hashBlock } from "./hasher";

type MdNode = { type: string; depth?: number; children?: MdNode[] };
type MdRoot = { type: "root"; children: MdNode[] };

export type MarkdownBlock = {
  blockId: string;
  headingPath: string;
  sourceHash: string;
  markdown: string;
};

const processor = remark().use(remarkParse).use(remarkStringify);

function nodeToMd(nodes: MdNode[]): string {
  const tree = { type: "root", children: nodes };
  return String(processor.stringify(tree as Parameters<typeof processor.stringify>[0])).trim();
}

export function parseMarkdownBlocks(
  markdown: string,
  maxDepth = 2,
): MarkdownBlock[] {
  const tree = processor.parse(markdown) as MdRoot;
  const blocks: MarkdownBlock[] = [];
  let headingPath = "intro";
  let buffer: MdNode[] = [];

  const flush = () => {
    const md = nodeToMd(buffer);
    if (!md && blocks.length === 0 && buffer.length === 0) return;
    const content = md || "";
    const id = blockIdFromHeading(headingPath);
    blocks.push({
      blockId: id,
      headingPath,
      sourceHash: hashBlock(headingPath, content),
      markdown: content,
    });
    buffer = [];
  };

  for (const node of tree.children) {
    if (node.type === "heading" && node.depth && node.depth <= maxDepth) {
      flush();
      const currentHeading = toString(node);
      headingPath = currentHeading || `h${node.depth}`;
      continue;
    }
    buffer.push(node);
  }
  flush();

  if (blocks.length === 0) {
    blocks.push({
      blockId: blockIdFromHeading("intro"),
      headingPath: "intro",
      sourceHash: hashBlock("intro", markdown),
      markdown,
    });
  }

  return blocks;
}

export function isProtectedLine(text: string): boolean {
  const t = text.trim();
  if (t.startsWith("```")) return true;
  if (t.startsWith("![")) return true;
  if (/^https?:\/\//.test(t)) return true;
  return false;
}

export function extractTranslatableText(markdown: string): string {
  const lines = markdown.split("\n");
  return lines
    .filter((line) => !isProtectedLine(line))
    .join("\n")
    .trim();
}
