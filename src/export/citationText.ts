import type { BundleSummary } from "../paper/bundle";
import { firstAuthorFamilyName, extractYear } from "../metadata/citeKey";

export function formatApaCitation(summary: BundleSummary, citeKey?: string): string {
  const author = summary.authors?.trim() || "Unknown";
  const year = extractYear(summary.year, summary.addedAt);
  const title = summary.title?.trim() || "Untitled";
  const journal = summary.journal?.trim();
  const doi = summary.doi?.trim();

  let text = `${author} (${year}). ${title}.`;
  if (journal) {
    text += ` *${journal}*`;
    if (summary.volume) {
      text += `, *${summary.volume}*`;
      if (summary.issue) {
        text += `(${summary.issue})`;
      }
    }
    if (summary.pages) {
      text += `, ${summary.pages}`;
    }
    text += ".";
  }
  if (doi) {
    text += ` https://doi.org/${doi.replace(/^https?:\/\/(dx\.)?doi\.org\//i, "")}`;
  }
  if (citeKey) {
    text += ` [${citeKey}]`;
  }
  return text;
}

export function formatIeeeInText(summary: BundleSummary): string {
  const family = firstAuthorFamilyName(summary.authors);
  const year = extractYear(summary.year, summary.addedAt);
  return `[${family}, ${year}]`;
}
