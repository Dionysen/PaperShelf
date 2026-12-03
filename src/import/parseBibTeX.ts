import type { BibliographicRecord } from "../metadata/bibliographicRecord";

export interface ParsedBibEntry {
  entryType: string;
  citeKey: string;
  fields: Record<string, string>;
}

/** Lightweight BibTeX parser for common export files (brace / quoted values). */
export function parseBibTeX(source: string): ParsedBibEntry[] {
  const entries: ParsedBibEntry[] = [];
  let i = 0;
  const len = source.length;

  const skipWsAndComments = (): void => {
    while (i < len) {
      if (/\s/.test(source[i]!)) {
        i += 1;
        continue;
      }
      if (source[i] === "%") {
        while (i < len && source[i] !== "\n") {
          i += 1;
        }
        continue;
      }
      break;
    }
  };

  const readIdentifier = (): string => {
    const start = i;
    while (i < len && /[\w:.+-]/.test(source[i]!)) {
      i += 1;
    }
    return source.slice(start, i);
  };

  const readBracedValue = (): string => {
    if (source[i] !== "{") {
      return "";
    }
    i += 1;
    let depth = 1;
    const start = i;
    while (i < len && depth > 0) {
      const ch = source[i]!;
      if (ch === "{") {
        depth += 1;
      } else if (ch === "}") {
        depth -= 1;
        if (depth === 0) {
          break;
        }
      }
      i += 1;
    }
    const value = source.slice(start, i);
    if (i < len && source[i] === "}") {
      i += 1;
    }
    return unescapeBibValue(value);
  };

  const readQuotedValue = (): string => {
    if (source[i] !== '"') {
      return "";
    }
    i += 1;
    const start = i;
    while (i < len && source[i] !== '"') {
      if (source[i] === "\\" && i + 1 < len) {
        i += 2;
        continue;
      }
      i += 1;
    }
    const value = source.slice(start, i);
    if (i < len && source[i] === '"') {
      i += 1;
    }
    return unescapeBibValue(value);
  };

  const readFieldValue = (): string => {
    skipWsAndComments();
    const ch = source[i];
    if (ch === "{") {
      return readBracedValue();
    }
    if (ch === '"') {
      return readQuotedValue();
    }
    const start = i;
    while (i < len && ![",", "}"].includes(source[i]!)) {
      i += 1;
    }
    return unescapeBibValue(source.slice(start, i).trim());
  };

  while (i < len) {
    skipWsAndComments();
    if (i >= len || source[i] !== "@") {
      i += 1;
      continue;
    }
    i += 1;
    let entryType = readIdentifier().toLowerCase();
    if (!entryType && source[i] === "{") {
      entryType = "string";
    }
    skipWsAndComments();
    if (source[i] !== "{") {
      continue;
    }
    i += 1;
    skipWsAndComments();
    const citeKey = readIdentifier();
    skipWsAndComments();
    if (source[i] === ",") {
      i += 1;
    }

    const fields: Record<string, string> = {};
    while (i < len) {
      skipWsAndComments();
      if (source[i] === "}") {
        i += 1;
        break;
      }
      const name = readIdentifier().toLowerCase();
      if (!name) {
        i += 1;
        continue;
      }
      skipWsAndComments();
      if (source[i] === "=") {
        i += 1;
      }
      const value = readFieldValue();
      if (value) {
        fields[name] = fields[name] ? `${fields[name]} ${value}` : value;
      }
      skipWsAndComments();
      if (source[i] === ",") {
        i += 1;
      }
    }

    if (citeKey || Object.keys(fields).length) {
      entries.push({ entryType, citeKey, fields });
    }
  }

  return entries;
}

export function bibEntryToRecord(entry: ParsedBibEntry): BibliographicRecord {
  const f = entry.fields;
  const year = f.year ?? f.date;
  const journal = f.journal ?? f.booktitle ?? f.publisher;
  const keywords = f.keywords
    ? f.keywords.split(/[;,]/).map((k) => k.trim()).filter(Boolean)
    : undefined;

  return {
    citeKey: entry.citeKey || undefined,
    title: cleanBibText(f.title),
    authors: cleanBibText(f.author ?? f.editor),
    year: year ? year.match(/\d{4}/)?.[0] ?? year : undefined,
    doi: normalizeDoiField(f.doi),
    journal: cleanBibText(journal),
    volume: f.volume,
    issue: f.number ?? f.issue,
    pages: f.pages,
    abstract: cleanBibText(f.abstract),
    url: f.url,
    publisher: cleanBibText(f.publisher),
    keywords,
  };
}

function cleanBibText(value: string | undefined): string | undefined {
  if (!value?.trim()) {
    return undefined;
  }
  return value
    .replace(/\{\}/g, "")
    .replace(/\\([&%$#_{}])/g, "$1")
    .replace(/[{}]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function unescapeBibValue(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

function normalizeDoiField(doi: string | undefined): string | undefined {
  if (!doi?.trim()) {
    return undefined;
  }
  return doi
    .trim()
    .replace(/^https?:\/\/(dx\.)?doi\.org\//i, "")
    .replace(/^doi:/i, "");
}
