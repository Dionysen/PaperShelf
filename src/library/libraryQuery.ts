import type { BundleSummary, ReadStatus } from "../paper/bundle";
import type { IndexedPdf } from "./PdfIndex";

export interface LibraryQuery {
  text: string;
  category?: string;
  tag?: string;
  readStatus?: ReadStatus;
  minRating?: number;
  favoritesOnly?: boolean;
  hasExtract?: boolean;
  hasTranslation?: boolean;
  doi?: string;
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

  if (query.readStatus && (summary?.readStatus ?? "unread") !== query.readStatus) {
    return false;
  }

  if (query.minRating !== undefined && (summary?.rating ?? 0) < query.minRating) {
    return false;
  }

  if (query.favoritesOnly && !summary?.favorite) {
    return false;
  }

  if (query.hasExtract === true && !summary?.hasExtract) {
    return false;
  }
  if (query.hasExtract === false && summary?.hasExtract) {
    return false;
  }

  if (query.hasTranslation === true && (summary?.translationSuffixes.length ?? 0) === 0) {
    return false;
  }
  if (query.hasTranslation === false && (summary?.translationSuffixes.length ?? 0) > 0) {
    return false;
  }

  if (query.doi?.trim()) {
    const norm = normalizeDoiQuery(query.doi);
    const paperDoi = normalizeDoiQuery(summary?.doi);
    if (!paperDoi || paperDoi !== norm) {
      return false;
    }
  }

  const needle = query.text.trim().toLowerCase();
  if (!needle) {
    return true;
  }

  return buildSearchHaystack(pdf, summary).includes(needle);
}

function normalizeDoiQuery(doi: string | undefined): string | undefined {
  if (!doi?.trim()) {
    return undefined;
  }
  return doi
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\/(dx\.)?doi\.org\//i, "")
    .replace(/^doi:/i, "");
}

function buildSearchHaystack(pdf: IndexedPdf, summary: BundleSummary | undefined): string {
  return [
    summary?.title,
    summary?.authors,
    summary?.year,
    summary?.category,
    summary?.doi,
    summary?.journal,
    summary?.abstract,
    summary?.citeKey,
    ...(summary?.keywords ?? []),
    ...(summary?.tags ?? []),
    pdf.relativePath,
  ]
    .filter((part): part is string => Boolean(part?.trim()))
    .join("\n")
    .toLowerCase();
}
