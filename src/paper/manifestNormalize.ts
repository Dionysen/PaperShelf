export function clampRating(value: number | undefined): number | undefined {
  if (value === undefined || Number.isNaN(value)) {
    return undefined;
  }
  const n = Math.round(value);
  if (n < 0) {
    return 0;
  }
  if (n > 5) {
    return 5;
  }
  return n;
}

export function normalizeTags(tags: string[] | undefined): string[] {
  if (!tags?.length) {
    return [];
  }
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of tags) {
    const tag = raw.trim();
    if (!tag) {
      continue;
    }
    const key = tag.toLowerCase();
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    out.push(tag);
  }
  return out.sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base" }));
}
