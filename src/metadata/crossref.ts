import type { BibliographicRecord } from "./bibliographicRecord";

export interface CrossrefAuthor {
  given?: string;
  family?: string;
  name?: string;
}

export interface CrossrefWork {
  DOI?: string;
  title?: string[];
  author?: CrossrefAuthor[];
  "container-title"?: string[];
  volume?: string;
  issue?: string;
  page?: string;
  abstract?: string;
  URL?: string;
  publisher?: string;
  published?: { "date-parts"?: number[][] };
  "published-print"?: { "date-parts"?: number[][] };
  "published-online"?: { "date-parts"?: number[][] };
  subject?: string[];
}

export interface CrossrefMessage {
  message?: CrossrefWork;
}

export function normalizeDoiForApi(doi: string): string {
  return doi
    .trim()
    .replace(/^https?:\/\/(dx\.)?doi\.org\//i, "")
    .replace(/^doi:/i, "");
}

export function crossrefUrl(doi: string): string {
  const normalized = encodeURIComponent(normalizeDoiForApi(doi));
  return `https://api.crossref.org/works/${normalized}`;
}

export function mapCrossrefWork(work: CrossrefWork): BibliographicRecord {
  const year = extractCrossrefYear(work);
  return {
    title: work.title?.[0]?.trim(),
    authors: formatCrossrefAuthors(work.author),
    year,
    doi: work.DOI ? normalizeDoiForApi(work.DOI) : undefined,
    journal: work["container-title"]?.[0]?.trim(),
    volume: work.volume,
    issue: work.issue,
    pages: work.page,
    abstract: stripCrossrefAbstract(work.abstract),
    url: work.URL,
    publisher: work.publisher,
    keywords: work.subject?.length ? [...work.subject] : undefined,
  };
}

export function parseCrossrefResponse(json: unknown): BibliographicRecord | undefined {
  if (!json || typeof json !== "object") {
    return undefined;
  }
  const msg = (json as CrossrefMessage).message;
  if (!msg) {
    return undefined;
  }
  return mapCrossrefWork(msg);
}

function extractCrossrefYear(work: CrossrefWork): string | undefined {
  const parts =
    work.published?.["date-parts"]?.[0] ??
    work["published-print"]?.["date-parts"]?.[0] ??
    work["published-online"]?.["date-parts"]?.[0];
  const y = parts?.[0];
  return y ? String(y) : undefined;
}

function formatCrossrefAuthors(authors: CrossrefAuthor[] | undefined): string | undefined {
  if (!authors?.length) {
    return undefined;
  }
  const names = authors
    .map((a) => {
      if (a.name?.trim()) {
        return a.name.trim();
      }
      const given = a.given?.trim() ?? "";
      const family = a.family?.trim() ?? "";
      return [given, family].filter(Boolean).join(" ");
    })
    .filter(Boolean);
  return names.length ? names.join(", ") : undefined;
}

function stripCrossrefAbstract(raw: string | undefined): string | undefined {
  if (!raw?.trim()) {
    return undefined;
  }
  return raw.replace(/<\/?[^>]+>/g, " ").replace(/\s+/g, " ").trim();
}
