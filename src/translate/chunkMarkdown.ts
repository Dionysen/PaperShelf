export interface MarkdownDocument {
  frontmatter: string | undefined;
  body: string;
}

export function splitFrontmatter(markdown: string): MarkdownDocument {
  const match = markdown.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!match) {
    return { frontmatter: undefined, body: markdown };
  }
  return {
    frontmatter: match[1],
    body: match[2].replace(/^\r?\n/, ""),
  };
}

/**
 * Split markdown body into translation chunks without breaking fences/paragraphs harshly.
 */
export function chunkMarkdownBody(body: string, maxChars = 3500): string[] {
  const blocks = body.split(/\n{2,}/);
  const chunks: string[] = [];
  let current = "";

  const pushCurrent = (): void => {
    const trimmed = current.trim();
    if (trimmed.length > 0) {
      chunks.push(trimmed);
    }
    current = "";
  };

  for (const block of blocks) {
    const candidate = current.length === 0 ? block : `${current}\n\n${block}`;
    if (candidate.length <= maxChars) {
      current = candidate;
      continue;
    }

    pushCurrent();

    if (block.length <= maxChars) {
      current = block;
      continue;
    }

    // Oversized single block: split by lines as a last resort.
    let lineChunk = "";
    for (const line of block.split("\n")) {
      const next = lineChunk.length === 0 ? line : `${lineChunk}\n${line}`;
      if (next.length > maxChars && lineChunk.length > 0) {
        chunks.push(lineChunk);
        lineChunk = line;
      } else {
        lineChunk = next;
      }
    }
    if (lineChunk.trim().length > 0) {
      chunks.push(lineChunk.trim());
    }
    current = "";
  }

  pushCurrent();
  return chunks;
}
