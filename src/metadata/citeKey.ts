/** First author family name for BibTeX-style keys. */
export function firstAuthorFamilyName(authors: string | undefined): string {
  if (!authors?.trim()) {
    return "unknown";
  }
  let first = authors.split(/[,;]|\band\b/i)[0]?.trim() || authors.trim();
  first = first.replace(/\bet\s+al\.?$/i, "").trim() || first;
  const parts = first.split(/\s+/).filter(Boolean);
  if (parts.length === 0) {
    return "unknown";
  }
  const last = parts[parts.length - 1];
  return sanitizeKeyPart(last);
}

export function titleKeyToken(title: string | undefined): string {
  if (!title?.trim()) {
    return "untitled";
  }
  const words = title
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]+/gu, " ")
    .split(/\s+/)
    .filter((w) => w.length > 2 && !STOP_WORDS.has(w));
  const token = (words[0] ?? title.split(/\s+/)[0] ?? "untitled").slice(0, 20);
  return sanitizeKeyPart(token) || "untitled";
}

const STOP_WORDS = new Set([
  "the",
  "a",
  "an",
  "on",
  "in",
  "of",
  "for",
  "and",
  "to",
  "with",
]);

export function extractYear(year: string | undefined, fallback?: string): string {
  const fromYear = year?.match(/\d{4}/)?.[0];
  if (fromYear) {
    return fromYear;
  }
  const fromFallback = fallback?.match(/\d{4}/)?.[0];
  return fromFallback ?? "nd";
}

export function generateCiteKey(options: {
  authors?: string;
  year?: string;
  title?: string;
}): string {
  const author = firstAuthorFamilyName(options.authors);
  const yr = extractYear(options.year);
  const title = titleKeyToken(options.title);
  return `${author}${yr}${title}`;
}

export function sanitizeKeyPart(part: string): string {
  return part
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9]+/g, "")
    .toLowerCase();
}

export function ensureUniqueCiteKey(base: string, used: Set<string>): string {
  let key = base || "item";
  if (!used.has(key)) {
    used.add(key);
    return key;
  }
  let i = 2;
  while (used.has(`${key}${i}`)) {
    i += 1;
  }
  const unique = `${key}${i}`;
  used.add(unique);
  return unique;
}
