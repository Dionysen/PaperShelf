import * as vscode from "vscode";
import type { BundleSummary } from "../paper/bundle";
import { readManifest, touchManifestModified, writeManifest, type PaperManifest } from "../paper/bundle";
import { mergeBibliographicIntoManifest, type BibliographicRecord } from "./bibliographicRecord";
import { readExtractBibliography } from "./extractFrontmatter";

export function summaryToBibliographic(summary: BundleSummary | undefined): BibliographicRecord | undefined {
  if (!summary) {
    return undefined;
  }
  return {
    title: summary.title,
    authors: summary.authors,
    year: summary.year,
    doi: summary.doi,
    journal: summary.journal,
    volume: summary.volume,
    issue: summary.issue,
    pages: summary.pages,
    abstract: summary.abstract,
    citeKey: summary.citeKey,
    keywords: summary.keywords?.length ? [...summary.keywords] : undefined,
  };
}

/**
 * Fill empty manifest fields from Library index cache and extract Markdown, optionally persist.
 */
export async function hydrateManifestForPanel(
  bundleDir: vscode.Uri,
  _pdfUri: vscode.Uri,
  summary: BundleSummary | undefined,
  persist: boolean,
): Promise<PaperManifest> {
  const manifest = (await readManifest(bundleDir)) ?? {
    version: 1 as const,
    id: "",
    pdf: "",
    displayName: "",
  };

  const before = JSON.stringify(manifest);
  const fromExtract = await readExtractBibliography(bundleDir, manifest);
  if (fromExtract) {
    mergeBibliographicIntoManifest(manifest, fromExtract, "fill-empty");
  }
  const fromSummary = summaryToBibliographic(summary);
  if (fromSummary) {
    mergeBibliographicIntoManifest(manifest, fromSummary, "fill-empty");
  }

  if (persist && JSON.stringify(manifest) !== before) {
    touchManifestModified(manifest);
    await writeManifest(bundleDir, manifest);
  }

  return manifest;
}
