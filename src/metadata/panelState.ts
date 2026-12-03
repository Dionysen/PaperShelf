import type { PaperManifest } from "../paper/bundle";
import { clampRating, normalizeTags } from "../paper/manifestNormalize";

export interface MetadataPanelFields {
  title: string;
  authors: string;
  year: string;
  doi: string;
  journal: string;
  volume: string;
  issue: string;
  pages: string;
  citeKey: string;
  category: string;
  tags: string;
  keywords: string;
  abstract: string;
  readStatus: string;
  rating: string;
  favorite: boolean;
  url: string;
  publisher: string;
}

export interface MetadataPanelPayload {
  pdfKey: string;
  pdfRelativePath: string;
  documentLabel: string;
  fields: MetadataPanelFields;
}

export function manifestToPanelFields(manifest: PaperManifest): MetadataPanelFields {
  return {
    title: manifest.title ?? "",
    authors: manifest.authors ?? "",
    year: manifest.year ?? "",
    doi: manifest.doi ?? "",
    journal: manifest.journal ?? "",
    volume: manifest.volume ?? "",
    issue: manifest.issue ?? "",
    pages: manifest.pages ?? "",
    citeKey: manifest.citeKey ?? "",
    category: manifest.category ?? "",
    tags: (manifest.tags ?? []).join(", "),
    keywords: (manifest.keywords ?? []).join(", "),
    abstract: manifest.abstract ?? "",
    readStatus: manifest.readStatus ?? "unread",
    rating: String(clampRating(manifest.rating) ?? 0),
    favorite: manifest.favorite === true,
    url: manifest.url ?? "",
    publisher: manifest.publisher ?? "",
  };
}

export function applyPanelFieldsToManifest(manifest: PaperManifest, fields: MetadataPanelFields): void {
  manifest.title = fields.title.trim() || undefined;
  manifest.authors = fields.authors.trim() || undefined;
  manifest.year = fields.year.trim() || undefined;
  manifest.doi = fields.doi.trim() || undefined;
  manifest.journal = fields.journal.trim() || undefined;
  manifest.volume = fields.volume.trim() || undefined;
  manifest.issue = fields.issue.trim() || undefined;
  manifest.pages = fields.pages.trim() || undefined;
  manifest.citeKey = fields.citeKey.trim() || undefined;
  manifest.category = fields.category.trim() || undefined;
  manifest.abstract = fields.abstract.trim() || undefined;
  manifest.url = fields.url.trim() || undefined;
  manifest.publisher = fields.publisher.trim() || undefined;

  manifest.tags = normalizeTags(
    fields.tags
      .split(/[,;]/)
      .map((t) => t.trim())
      .filter(Boolean),
  );
  manifest.keywords = fields.keywords
    .split(/[,;]/)
    .map((k) => k.trim())
    .filter(Boolean);

  const rs = fields.readStatus.trim();
  if (rs === "unread" || rs === "reading" || rs === "read") {
    manifest.readStatus = rs;
  }

  const ratingNum = Number(fields.rating);
  manifest.rating = clampRating(Number.isFinite(ratingNum) ? ratingNum : undefined);
  if (manifest.rating === 0) {
    manifest.rating = undefined;
  }

  manifest.favorite = fields.favorite;
}

export function splitListInput(raw: string): string[] {
  return raw
    .split(/[,;]/)
    .map((part) => part.trim())
    .filter(Boolean);
}
