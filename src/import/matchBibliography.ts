import type { ParsedBibEntry } from "./parseBibTeX";
import { bibEntryToRecord } from "./parseBibTeX";
import { normalizeDoi } from "../library/duplicates";
import { normalizeTitle } from "../library/duplicates";

export interface LibraryMatchTarget {
  pdfUriKey: string;
  relativePath: string;
  citeKey?: string;
  doi?: string;
  title?: string;
}

export type BibMatchReason = "citeKey" | "doi" | "title" | "file";

export interface BibMatchResult {
  entry: ParsedBibEntry;
  target?: LibraryMatchTarget;
  reason?: BibMatchReason;
}

export function matchBibEntriesToLibrary(
  entries: ParsedBibEntry[],
  targets: LibraryMatchTarget[],
): BibMatchResult[] {
  const byCiteKey = new Map<string, LibraryMatchTarget>();
  const byDoi = new Map<string, LibraryMatchTarget>();
  const byTitle = new Map<string, LibraryMatchTarget>();
  const byFile = new Map<string, LibraryMatchTarget>();

  for (const t of targets) {
    const key = t.citeKey?.trim().toLowerCase();
    if (key) {
      byCiteKey.set(key, t);
    }
    const doi = normalizeDoi(t.doi);
    if (doi) {
      byDoi.set(doi, t);
    }
    const title = normalizeTitle(t.title);
    if (title.length >= 8) {
      byTitle.set(title, t);
    }
    const fileBase = basenameLower(t.relativePath);
    if (fileBase) {
      byFile.set(fileBase, t);
    }
  }

  const used = new Set<string>();

  return entries.map((entry) => {
    const record = bibEntryToRecord(entry);
    const citeKey = (entry.citeKey || record.citeKey)?.trim().toLowerCase();
    if (citeKey) {
      const hit = byCiteKey.get(citeKey);
      if (hit && !used.has(hit.pdfUriKey)) {
        used.add(hit.pdfUriKey);
        return { entry, target: hit, reason: "citeKey" as const };
      }
    }

    const doi = normalizeDoi(record.doi);
    if (doi) {
      const hit = byDoi.get(doi);
      if (hit && !used.has(hit.pdfUriKey)) {
        used.add(hit.pdfUriKey);
        return { entry, target: hit, reason: "doi" as const };
      }
    }

    const fileField = entry.fields.file?.trim();
    if (fileField) {
      const base = basenameLower(fileField);
      const hit = byFile.get(base);
      if (hit && !used.has(hit.pdfUriKey)) {
        used.add(hit.pdfUriKey);
        return { entry, target: hit, reason: "file" as const };
      }
    }

    const title = normalizeTitle(record.title);
    if (title.length >= 8) {
      const hit = byTitle.get(title);
      if (hit && !used.has(hit.pdfUriKey)) {
        used.add(hit.pdfUriKey);
        return { entry, target: hit, reason: "title" as const };
      }
    }

    return { entry };
  });
}

function basenameLower(relativePath: string): string {
  const name = relativePath.split("/").pop() ?? relativePath;
  return name.toLowerCase();
}
