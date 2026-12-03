import type { BundleSummary } from "../paper/bundle";
import type { IndexedPdf } from "./PdfIndex";
import { paperMatchesQuery, type LibraryQuery } from "./libraryQuery";
import { sortPapers, type LibrarySortKey, type SortDirection } from "./librarySort";

export interface CatalogPaper {
  relativePath: string;
  pdfUriKey: string;
  summary?: BundleSummary;
}

export function buildCatalog(
  pdfs: IndexedPdf[],
  getSummary: (pdf: IndexedPdf) => BundleSummary | undefined,
  query?: LibraryQuery,
  sortKey?: LibrarySortKey,
  sortDirection: SortDirection = "asc",
): CatalogPaper[] {
  const q = query ?? { text: "" };
  const filtered = pdfs
    .filter((pdf) => paperMatchesQuery(pdf, getSummary(pdf), q))
    .map((pdf) => ({
      relativePath: pdf.relativePath,
      pdfUriKey: pdf.uri.toString(),
      summary: getSummary(pdf),
    }));

  if (!sortKey) {
    return filtered;
  }
  return sortPapers(filtered, sortKey, sortDirection);
}
