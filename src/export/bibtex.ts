import type { BundleSummary } from "../paper/bundle";
import { ensureUniqueCiteKey, generateCiteKey } from "../metadata/citeKey";

export interface BibExportItem {
  relativePath: string;
  summary: BundleSummary;
}

export function bibtexEscape(value: string): string {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/{/g, "\\{")
    .replace(/}/g, "\\}")
    .replace(/\n/g, " ");
}

export function resolveBibKey(
  item: BibExportItem,
  used: Set<string>,
): string {
  const existing = item.summary.citeKey?.trim();
  if (existing) {
    return ensureUniqueCiteKey(existing, used);
  }
  const generated = generateCiteKey({
    authors: item.summary.authors,
    year: item.summary.year,
    title: item.summary.title,
  });
  return ensureUniqueCiteKey(generated, used);
}

export function formatBibTeXEntry(item: BibExportItem, citeKey: string): string {
  const s = item.summary;
  const lines: string[] = [`@article{${citeKey},`];

  const push = (field: string, value?: string): void => {
    if (value?.trim()) {
      lines.push(`  ${field} = {${bibtexEscape(value.trim())}},`);
    }
  };

  push("title", s.title);
  push("author", s.authors);
  push("year", s.year);
  push("journal", s.journal);
  push("volume", s.volume);
  push("number", s.issue);
  push("pages", s.pages);
  push("doi", s.doi);
  push("abstract", s.abstract);
  push("keywords", s.keywords.join("; "));
  push("file", item.relativePath);

  if (lines[lines.length - 1]?.endsWith(",")) {
    lines[lines.length - 1] = lines[lines.length - 1]!.slice(0, -1);
  }
  lines.push("}");
  return lines.join("\n");
}

export function exportBibTeXLibrary(items: BibExportItem[]): string {
  const used = new Set<string>();
  const blocks = items.map((item) => {
    const key = resolveBibKey(item, used);
    return formatBibTeXEntry(item, key);
  });
  return `${blocks.join("\n\n")}\n`;
}
