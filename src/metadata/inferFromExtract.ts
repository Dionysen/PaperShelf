import type { PaperInfo } from "../pdf/extractPdfText";
import type { PaperManifest } from "../paper/bundle";
import { touchManifestModified } from "../paper/bundle";
import { generateCiteKey } from "./citeKey";
import { bibliographicFromExtractMarkdown } from "./extractMarkdownMeta";
import { mergeBibliographicIntoManifest } from "./bibliographicRecord";
import { inferDoiFromText, yearFromPdfInfo } from "./pdfInferMeta";

export { inferDoiFromText, yearFromPdfInfo } from "./pdfInferMeta";

export function applyExtractToManifest(
  manifest: PaperManifest,
  options: {
    title: string;
    info: PaperInfo;
    pdfInfo?: Record<string, unknown>;
    joinedText?: string;
    markdown?: string;
  },
): void {
  const { title, info, pdfInfo, joinedText, markdown } = options;
  manifest.title = title.trim() || manifest.title;
  if (info.authors?.trim()) {
    manifest.authors = info.authors.trim();
  }
  if (info.keywords.length) {
    manifest.keywords = [...info.keywords];
  }
  const abstract = info.abstract?.trim() || info.simpleSummary?.trim();
  if (abstract) {
    manifest.abstract = abstract;
  }

  const year = yearFromPdfInfo(pdfInfo);
  if (year) {
    manifest.year = year;
  }

  const subject =
    typeof pdfInfo?.Subject === "string" && pdfInfo.Subject.trim()
      ? pdfInfo.Subject.trim()
      : undefined;
  if (subject && !manifest.abstract) {
    manifest.abstract = subject;
  }

  const doi = inferDoiFromText(joinedText ?? "");
  if (doi) {
    manifest.doi = doi;
  }

  if (markdown?.trim()) {
    mergeBibliographicIntoManifest(
      manifest,
      bibliographicFromExtractMarkdown(markdown),
      "overwrite",
    );
  }

  if (!manifest.citeKey?.trim()) {
    manifest.citeKey = generateCiteKey({
      authors: manifest.authors,
      year: manifest.year,
      title: manifest.title,
    });
  }

  touchManifestModified(manifest);
}
