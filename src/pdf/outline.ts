export interface OutlineNode {
  title: string;
  items: OutlineNode[];
}

export function normalizeOutline(raw: unknown): OutlineNode[] {
  if (!Array.isArray(raw)) {
    return [];
  }

  return raw
    .map((node) => normalizeOutlineNode(node))
    .filter((node): node is OutlineNode => node !== undefined);
}

function normalizeOutlineNode(raw: unknown): OutlineNode | undefined {
  if (!raw || typeof raw !== "object") {
    return undefined;
  }

  const node = raw as { title?: unknown; items?: unknown };
  const title = typeof node.title === "string" ? node.title.replace(/\s+/g, " ").trim() : "";
  if (!title) {
    return undefined;
  }

  const items = Array.isArray(node.items)
    ? node.items
        .map((child) => normalizeOutlineNode(child))
        .filter((child): child is OutlineNode => child !== undefined)
    : [];

  return { title, items };
}

/** Nested markdown list with heading anchors. */
export function formatOutlineAsMarkdown(outline: OutlineNode[]): string {
  if (outline.length === 0) {
    return "";
  }

  const lines: string[] = [];
  const walk = (nodes: OutlineNode[], depth: number): void => {
    for (const node of nodes) {
      const indent = "  ".repeat(depth);
      lines.push(`${indent}- [${node.title}](#${markdownSlug(node.title)})`);
      walk(node.items, depth + 1);
    }
  };
  walk(outline, 0);
  return lines.join("\n");
}

/**
 * Promote outline-matched single-line paragraphs to markdown headings.
 * Depth 1 → ## (paper title already owns #).
 */
export function promoteOutlineHeadings(content: string, outline: OutlineNode[]): string {
  if (outline.length === 0) {
    return content;
  }

  const entries: Array<{ title: string; depth: number; pattern: RegExp }> = [];
  const collect = (nodes: OutlineNode[], depth: number): void => {
    for (const node of nodes) {
      const escaped = escapeRegExp(node.title);
      entries.push({
        title: node.title,
        depth,
        pattern: new RegExp(`^(?:\\d+(?:\\.\\d+)*\\.?\\s+)?${escaped}\\.?\\s*$`, "i"),
      });
      collect(node.items, depth + 1);
    }
  };
  collect(outline, 1);
  entries.sort((a, b) => b.title.length - a.title.length);

  return content
    .split(/\n\n+/)
    .map((paragraph) => {
      const line = paragraph.trim();
      if (!line || line.includes("\n") || line.startsWith("#")) {
        return paragraph;
      }

      for (const entry of entries) {
        if (entry.pattern.test(line)) {
          const level = Math.min(entry.depth + 1, 6);
          return `${"#".repeat(level)} ${entry.title}`;
        }
      }
      return paragraph;
    })
    .join("\n\n");
}

export function markdownSlug(text: string): string {
  return text
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s-]/gu, "")
    .replace(/\s+/g, "-");
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
