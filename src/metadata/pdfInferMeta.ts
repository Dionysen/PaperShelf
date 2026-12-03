export function inferDoiFromText(text: string): string | undefined {
  const match = text.match(
    /(?:doi:\s*|https?:\/\/(?:dx\.)?doi\.org\/)(10\.\S+)/i,
  );
  if (match?.[1]) {
    return match[1].replace(/[.)\]}>]+$/, "");
  }
  const bare = text.match(/\b(10\.\d{4,9}\/\S+)/i);
  return bare?.[1]?.replace(/[.)\]}>]+$/, "");
}

export function yearFromPdfInfo(info: Record<string, unknown> | undefined): string | undefined {
  if (!info) {
    return undefined;
  }
  const raw =
    asString(info.CreationDate) ??
    asString(info.ModDate) ??
    asString(info.Year);
  if (!raw) {
    return undefined;
  }
  const match = raw.match(/(\d{4})/);
  return match?.[1];
}

function asString(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}
