import type { BundleSummary } from "../paper/bundle";

export interface RisExportItem {
  relativePath: string;
  summary: BundleSummary;
}

function risLine(tag: string, value: string): string {
  return `${tag}  - ${value.replace(/\r?\n/g, " ")}`;
}

export function formatRisEntry(item: RisExportItem): string {
  const s = item.summary;
  const lines: string[] = ["TY  - JOUR"];
  if (s.title) {
    lines.push(risLine("TI", s.title));
  }
  if (s.authors) {
    for (const author of splitAuthors(s.authors)) {
      lines.push(risLine("AU", author));
    }
  }
  if (s.year) {
    lines.push(risLine("PY", s.year));
  }
  if (s.journal) {
    lines.push(risLine("JO", s.journal));
  }
  if (s.volume) {
    lines.push(risLine("VL", s.volume));
  }
  if (s.issue) {
    lines.push(risLine("IS", s.issue));
  }
  if (s.pages) {
    lines.push(risLine("SP", s.pages));
  }
  if (s.doi) {
    lines.push(risLine("DO", s.doi));
  }
  if (s.abstract) {
    lines.push(risLine("AB", s.abstract));
  }
  if (s.keywords.length) {
    lines.push(risLine("KW", s.keywords.join("; ")));
  }
  lines.push(risLine("L1", item.relativePath));
  lines.push("ER  - ");
  return lines.join("\n");
}

export function exportRisLibrary(items: RisExportItem[]): string {
  return `${items.map((item) => formatRisEntry(item)).join("\n\n")}\n`;
}

function splitAuthors(authors: string): string[] {
  return authors
    .split(/[,;]|\band\b/i)
    .map((a) => a.trim())
    .filter(Boolean);
}
