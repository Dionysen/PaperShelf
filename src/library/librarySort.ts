import type { BundleSummary } from "../paper/bundle";

export type LibrarySortKey = "title" | "year" | "author" | "rating" | "added" | "modified";
export type SortDirection = "asc" | "desc";

export interface SortablePaper {
  relativePath: string;
  summary?: BundleSummary;
}

export function comparePapers(
  a: SortablePaper,
  b: SortablePaper,
  key: LibrarySortKey,
  direction: SortDirection,
): number {
  const factor = direction === "asc" ? 1 : -1;
  const va = sortValue(a, key);
  const vb = sortValue(b, key);

  if (typeof va === "number" && typeof vb === "number") {
    return (va - vb) * factor;
  }

  const sa = String(va ?? "");
  const sb = String(vb ?? "");
  return sa.localeCompare(sb, undefined, { sensitivity: "base", numeric: true }) * factor;
}

export function sortPapers<T extends SortablePaper>(
  items: T[],
  key: LibrarySortKey,
  direction: SortDirection,
): T[] {
  return [...items].sort((a, b) => comparePapers(a, b, key, direction));
}

function sortValue(paper: SortablePaper, key: LibrarySortKey): string | number | undefined {
  const s = paper.summary;
  switch (key) {
    case "title":
      return s?.title?.trim() || paper.relativePath;
    case "year":
      return parseYear(s?.year) ?? 0;
    case "author":
      return s?.authors?.trim() || "~";
    case "rating":
      return s?.rating ?? -1;
    case "added":
      return s?.addedAt ?? "";
    case "modified":
      return s?.modifiedAt ?? s?.addedAt ?? "";
    default:
      return paper.relativePath;
  }
}

function parseYear(year: string | undefined): number | undefined {
  const match = year?.match(/\d{4}/);
  return match ? Number(match[0]) : undefined;
}
