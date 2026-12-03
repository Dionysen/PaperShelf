import type { BibliographicRecord } from "../metadata/bibliographicRecord";

export interface ParsedRisEntry {
  type: string;
  tags: Record<string, string[]>;
}

/** Parse RIS records (TY/ER blocks). */
export function parseRis(source: string): ParsedRisEntry[] {
  const entries: ParsedRisEntry[] = [];
  let current: ParsedRisEntry | undefined;

  for (const rawLine of source.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) {
      continue;
    }
    const match = line.match(/^([A-Z0-9]{2})\s+-\s*(.*)$/);
    if (!match) {
      continue;
    }
    const tag = match[1]!;
    const value = match[2] ?? "";

    if (tag === "TY") {
      current = { type: value, tags: {} };
      entries.push(current);
      continue;
    }
    if (!current) {
      continue;
    }
    if (tag === "ER") {
      current = undefined;
      continue;
    }
    const list = current.tags[tag] ?? [];
    list.push(value);
    current.tags[tag] = list;
  }

  return entries.filter((e) => Object.keys(e.tags).length > 0 || e.type);
}

export function risEntryToRecord(entry: ParsedRisEntry): BibliographicRecord {
  const t = entry.tags;
  const first = (tag: string) => t[tag]?.[0]?.trim();
  const join = (tag: string, sep: string) => (t[tag]?.length ? t[tag]!.join(sep) : undefined);

  const year = first("PY") ?? first("Y1");
  const keywords = t.KW?.map((k) => k.trim()).filter(Boolean);

  return {
    title: first("TI") ?? first("T1"),
    authors: join("AU", ", ") ?? join("A1", ", "),
    year: year?.match(/\d{4}/)?.[0] ?? year,
    doi: normalizeDoiField(first("DO")),
    journal: first("JO") ?? first("JF") ?? first("T2"),
    volume: first("VL"),
    issue: first("IS"),
    pages: first("SP"),
    abstract: first("AB"),
    url: first("UR"),
    publisher: first("PB"),
    keywords,
  };
}

function normalizeDoiField(doi: string | undefined): string | undefined {
  if (!doi?.trim()) {
    return undefined;
  }
  return doi.trim().replace(/^https?:\/\/(dx\.)?doi\.org\//i, "").replace(/^doi:/i, "");
}
