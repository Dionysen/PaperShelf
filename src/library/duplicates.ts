import type { BundleSummary } from "../paper/bundle";

export interface LibraryPaperRef {
  id: string;
  relativePath: string;
  summary?: BundleSummary;
}

export interface DuplicateGroup {
  reason: "doi" | "title";
  key: string;
  items: LibraryPaperRef[];
}

export function normalizeTitle(title: string | undefined): string {
  return (title ?? "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function normalizeDoi(doi: string | undefined): string | undefined {
  if (!doi?.trim()) {
    return undefined;
  }
  return doi
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\/(dx\.)?doi\.org\//i, "")
    .replace(/^doi:/i, "");
}

export function findDuplicateGroups(items: LibraryPaperRef[]): DuplicateGroup[] {
  const byDoi = new Map<string, LibraryPaperRef[]>();
  const byTitle = new Map<string, LibraryPaperRef[]>();

  for (const item of items) {
    const doi = normalizeDoi(item.summary?.doi);
    if (doi) {
      const list = byDoi.get(doi) ?? [];
      list.push(item);
      byDoi.set(doi, list);
    }

    const title = normalizeTitle(item.summary?.title);
    if (title.length >= 8) {
      const list = byTitle.get(title) ?? [];
      list.push(item);
      byTitle.set(title, list);
    }
  }

  const groups: DuplicateGroup[] = [];

  for (const [key, refs] of byDoi) {
    if (refs.length > 1) {
      groups.push({ reason: "doi", key, items: refs });
    }
  }

  for (const [key, refs] of byTitle) {
    if (refs.length > 1) {
      const doiGrouped = new Set(
        refs
          .map((r) => normalizeDoi(r.summary?.doi))
          .filter((d): d is string => Boolean(d)),
      );
      if (doiGrouped.size > 1) {
        continue;
      }
      const already = groups.some(
        (g) => g.reason === "doi" && g.items.some((i) => refs.some((r) => r.id === i.id)),
      );
      if (!already) {
        groups.push({ reason: "title", key, items: refs });
      }
    }
  }

  return groups.sort((a, b) => a.key.localeCompare(b.key));
}
