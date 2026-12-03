import type { BundleSummary } from "../paper/bundle";

export const PAPER_CONTEXT_ROOT = "paper";

export function buildPaperContextValue(
  summary?: Pick<BundleSummary, "hasExtract" | "translationSuffixes">,
  hasLegacyExtract?: boolean,
): string {
  const parts: string[] = [PAPER_CONTEXT_ROOT];
  if (summary?.hasExtract || hasLegacyExtract) {
    parts.push("extract");
  }
  for (const suffix of summary?.translationSuffixes ?? []) {
    parts.push(`trans.${suffix}`);
  }
  return parts.join(",");
}
