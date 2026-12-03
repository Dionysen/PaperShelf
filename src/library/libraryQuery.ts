import type { BundleSummary } from "../paper/bundle";
import type { IndexedPdf } from "./PdfIndex";

export interface LibraryQuery {
  /** Free-text search (title, authors, keywords, tags, path). */
  text: string;
  /** When set, only papers in this category. */
  category?: string;
  /** When set, only papers with this tag. */
  tag?: string;
}

export const EMPTY_LIBRARY_QUERY: LibraryQuery = { text: "" };

export function paperMatchesQuery(
  pdf: IndexedPdf,
  summary: BundleSummary | undefined,
  query: LibraryQuery,
): boolean {
  if (query.category) {
    const cat = summary?.category?.trim() || "";
    if (query.category === "__uncategorized__") {
      if (cat.length > 0) {
        return false;
      }
    } else if (cat.localeCompare(query.category, undefined, { sensitivity: "accent" }) !== 0) {
      return false;
    }
  }

  if (query.tag) {
    const tags = summary?.tags ?? [];
    const hit = tags.some((t) => t.localeCompare(query.tag!, undefined, { sensitivity: "accent" }) === 0);
    if (!hit) {
      return false;
    }
  }

  const needle = query.text.trim().toLowerCase();
  if (!needle) {
    return true;
  }

  const haystack = buildSearchHaystack(pdf, summary);
  return haystack.includes(needle);
}

function buildSearchHaystack(pdf: IndexedPdf, summary: BundleSummary | undefined): string {
  return [
    summary?.title,
    summary?.authors,
    summary?.year,
    summary?.category,
    ...(summary?.keywords ?? []),
    ...(summary?.tags ?? []),
    pdf.relativePath,
  ]
    .filter((part): part is string => Boolean(part?.trim()))
    .join("\n")
    .toLowerCase();
}
