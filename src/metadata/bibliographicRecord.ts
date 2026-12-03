import type { PaperManifest } from "../paper/bundle";
import { normalizeTags, touchManifestModified } from "../paper/bundle";

export interface BibliographicRecord {
  title?: string;
  authors?: string;
  year?: string;
  doi?: string;
  journal?: string;
  volume?: string;
  issue?: string;
  pages?: string;
  abstract?: string;
  keywords?: string[];
  citeKey?: string;
  url?: string;
  publisher?: string;
}

export type BibliographicMergeMode = "fill-empty" | "overwrite";

export function mergeBibliographicIntoManifest(
  manifest: PaperManifest,
  record: BibliographicRecord,
  mode: BibliographicMergeMode,
): string[] {
  const updated: string[] = [];
  const set = (field: keyof BibliographicRecord, value: string | string[] | undefined): void => {
    if (value === undefined) {
      return;
    }
    if (Array.isArray(value)) {
      if (!value.length) {
        return;
      }
      const existing = manifest.keywords ?? [];
      const next = mode === "overwrite" ? value : [...existing, ...value.filter((k) => !existing.includes(k))];
      if (next.length !== existing.length || mode === "overwrite") {
        manifest.keywords = normalizeTags(next);
        updated.push("keywords");
      }
      return;
    }
    const trimmed = value.trim();
    if (!trimmed) {
      return;
    }
    const manifestKey = field as keyof PaperManifest;
    const current = manifest[manifestKey];
    if (mode === "fill-empty" && typeof current === "string" && current.trim()) {
      return;
    }
    if (field === "citeKey") {
      manifest.citeKey = trimmed;
      updated.push("citeKey");
      return;
    }
    switch (field) {
      case "title":
        manifest.title = trimmed;
        updated.push("title");
        break;
      case "authors":
        manifest.authors = trimmed;
        updated.push("authors");
        break;
      case "year":
        manifest.year = trimmed;
        updated.push("year");
        break;
      case "doi":
        manifest.doi = trimmed;
        updated.push("doi");
        break;
      case "journal":
        manifest.journal = trimmed;
        updated.push("journal");
        break;
      case "volume":
        manifest.volume = trimmed;
        updated.push("volume");
        break;
      case "issue":
        manifest.issue = trimmed;
        updated.push("issue");
        break;
      case "pages":
        manifest.pages = trimmed;
        updated.push("pages");
        break;
      case "abstract":
        manifest.abstract = trimmed;
        updated.push("abstract");
        break;
      case "url":
        manifest.url = trimmed;
        updated.push("url");
        break;
      case "publisher":
        manifest.publisher = trimmed;
        updated.push("publisher");
        break;
      default:
        break;
    }
  };

  set("title", record.title);
  set("authors", record.authors);
  set("year", record.year);
  set("doi", record.doi);
  set("journal", record.journal);
  set("volume", record.volume);
  set("issue", record.issue);
  set("pages", record.pages);
  set("abstract", record.abstract);
  set("citeKey", record.citeKey);
  set("url", record.url);
  set("publisher", record.publisher);
  set("keywords", record.keywords);

  if (updated.length) {
    touchManifestModified(manifest);
  }
  return updated;
}
