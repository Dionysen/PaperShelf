import type { BibliographicRecord } from "./bibliographicRecord";
import { splitFrontmatter } from "../translate/chunkMarkdown";

export function parseFrontmatterBlock(frontmatter: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const line of frontmatter.split(/\r?\n/)) {
    const idx = line.indexOf(":");
    if (idx === -1) {
      continue;
    }
    const key = line.slice(0, idx).trim().toLowerCase();
    const raw = line.slice(idx + 1).trim();
    if (key) {
      out[key] = raw;
    }
  }
  return out;
}

export function parseFrontmatterValue(raw: string): string | undefined {
  if (!raw.trim()) {
    return undefined;
  }
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (typeof parsed === "string") {
      return parsed.trim() || undefined;
    }
    if (Array.isArray(parsed)) {
      return parsed.map(String).join("; ");
    }
  } catch {
    // plain
  }
  const unquoted = raw.replace(/^["']|["']$/g, "").trim();
  return unquoted || undefined;
}

export function bibliographicFromExtractMarkdown(markdown: string): BibliographicRecord {
  const { frontmatter, body } = splitFrontmatter(markdown);
  const record: BibliographicRecord = {};
  if (frontmatter) {
    const fields = parseFrontmatterBlock(frontmatter);
    record.title = parseFrontmatterValue(fields.title ?? "");
    record.authors = parseFrontmatterValue(fields.authors ?? "");
    record.abstract =
      parseFrontmatterValue(fields.abstract ?? "") ??
      parseFrontmatterValue(fields.simplesummary ?? "");
    const kw = fields.keywords;
    if (kw) {
      try {
        const parsed = JSON.parse(kw) as unknown;
        if (Array.isArray(parsed)) {
          record.keywords = parsed.map(String).filter(Boolean);
        }
      } catch {
        const parsed = parseFrontmatterValue(kw);
        if (parsed) {
          record.keywords = parsed.split(/[;|]/).map((k) => k.trim()).filter(Boolean);
        }
      }
    }
  }

  if (!record.authors) {
    const match = body.match(/^\*\*Authors:\*\*\s*(.+)$/m);
    if (match?.[1]) {
      record.authors = match[1].trim();
    }
  }
  if (!record.title) {
    const h1 = body.match(/^#\s+(.+)$/m);
    if (h1?.[1]) {
      record.title = h1[1].trim();
    }
  }
  if (!record.keywords?.length) {
    const match = body.match(/^\*\*Keywords:\*\*\s*(.+)$/m);
    if (match?.[1]) {
      record.keywords = match[1].split(/[;|]/).map((k) => k.trim()).filter(Boolean);
    }
  }
  if (!record.abstract) {
    const abs = body.match(/^##\s+Abstract\s*\n+([\s\S]*?)(?=\n##|\n#|$)/m);
    if (abs?.[1]) {
      record.abstract = abs[1].trim();
    }
  }

  return record;
}
