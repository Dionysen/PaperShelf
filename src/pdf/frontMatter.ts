export interface ParsedFrontMatter {
  authors?: string;
  affiliations: string[];
  correspondence?: string;
  simpleSummary?: string;
  abstract?: string;
  keywords: string[];
  /** Body starting at the first numbered section (e.g. "1. Introduction"). */
  content: string;
}

const SECTION_START_RE = /(?:^|\n)(\d+\.\s+[A-ZÀ-ÖØ-Þ][^\n]{0,120})(?=\n|$)/;
const PUBLISHER_NOISE_RE =
  /^(citation|academic editor|received|revised|accepted|published|copyright|licensee|https?:|doi:|biology|review|article|open access)\b/i;

/**
 * Pull author block / Simple Summary from the PDF front matter and drop
 * publisher chrome plus duplicate Abstract/Keywords from the body.
 */
export function parseAndStripFrontMatter(body: string, title?: string): ParsedFrontMatter {
  const section = body.match(SECTION_START_RE);
  if (!section || section.index === undefined) {
    return {
      affiliations: [],
      keywords: [],
      content: body.trim(),
    };
  }

  const headingOffset = section[0].startsWith("\n") ? section.index + 1 : section.index;
  const front = body.slice(0, headingOffset).trim();
  const content = body.slice(headingOffset).trim();

  const labeled = extractLabeledBlocks(front);
  const authorBlock = extractAuthorBlock(front, title);

  return {
    authors: authorBlock.authors,
    affiliations: authorBlock.affiliations,
    correspondence: authorBlock.correspondence ?? labeled.correspondence,
    simpleSummary: labeled.simpleSummary,
    abstract: labeled.abstract,
    keywords: labeled.keywords,
    content,
  };
}

function extractLabeledBlocks(front: string): {
  simpleSummary?: string;
  abstract?: string;
  keywords: string[];
  correspondence?: string;
} {
  const simpleSummary = matchLabeledBlock(front, "Simple Summary");
  const abstract = matchLabeledBlock(front, "Abstract");
  const keywordsRaw = matchLabeledBlock(front, "Keywords?");
  const correspondence = front.match(/\*\s*Correspondence:\s*([^\n]+)/i)?.[1]?.trim();

  const keywords =
    keywordsRaw
      ?.split(/[;|]/)
      .map((part) => part.trim())
      .filter(Boolean) ?? [];

  return {
    simpleSummary: cleanProse(simpleSummary),
    abstract: cleanProse(abstract),
    keywords,
    correspondence: correspondence ? cleanProse(correspondence) : undefined,
  };
}

function matchLabeledBlock(text: string, label: string): string | undefined {
  const re = new RegExp(
    `(?:^|\\n)\\s*${label}\\s*:\\s*([\\s\\S]*?)(?=(?:\\n\\s*(?:Simple Summary|Abstract|Keywords?)\\s*:)|$)`,
    "i",
  );
  const match = text.match(re);
  return match?.[1]?.trim();
}

function extractAuthorBlock(
  front: string,
  title?: string,
): {
  authors?: string;
  affiliations: string[];
  correspondence?: string;
} {
  const paragraphs = front
    .split(/\n+/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);

  const correspondenceIndex = paragraphs.findIndex((line) =>
    /^\*\s*Correspondence:/i.test(line),
  );
  const correspondence =
    correspondenceIndex >= 0
      ? paragraphs[correspondenceIndex].replace(/^\*\s*Correspondence:\s*/i, "").trim()
      : undefined;

  const stopIndex = findAuthorRegionEnd(paragraphs, correspondenceIndex);
  const region = paragraphs.slice(0, stopIndex);

  const affiliationIndexes: number[] = [];
  for (let i = 0; i < region.length; i += 1) {
    if (/^\d+\s+\S/.test(region[i]) && looksLikeAffiliation(region[i])) {
      affiliationIndexes.push(i);
    }
  }

  const affiliations = affiliationIndexes.map((index) =>
    region[index].replace(/\s+/g, " ").trim(),
  );

  let authors: string | undefined;
  if (affiliationIndexes.length > 0) {
    const authorIndex = affiliationIndexes[0] - 1;
    if (authorIndex >= 0 && looksLikeAuthorLine(region[authorIndex], title)) {
      authors = normalizeAuthorLine(region[authorIndex]);
    }
  } else {
    const fallback = [...region]
      .reverse()
      .find((line) => looksLikeAuthorLine(line, title) && !PUBLISHER_NOISE_RE.test(line));
    if (fallback) {
      authors = normalizeAuthorLine(fallback);
    }
  }

  return { authors, affiliations, correspondence: cleanProse(correspondence) };
}

function findAuthorRegionEnd(paragraphs: string[], correspondenceIndex: number): number {
  const labeledIndex = paragraphs.findIndex((line) =>
    /^(simple summary|abstract|keywords?)\s*:/i.test(line),
  );
  const candidates = [correspondenceIndex >= 0 ? correspondenceIndex + 1 : -1, labeledIndex].filter(
    (index) => index >= 0,
  );
  if (candidates.length === 0) {
    return paragraphs.length;
  }
  return Math.min(...candidates);
}

function looksLikeAffiliation(line: string): boolean {
  return /(university|institute|inc\.?|ltd\.?|laboratory|department|school|hospital|center|centre|college|japan|china|usa|uk|germany|france|@)/i.test(
    line,
  );
}

function looksLikeAuthorLine(line: string, title?: string): boolean {
  if (title && normalizeComparable(line) === normalizeComparable(title)) {
    return false;
  }
  if (PUBLISHER_NOISE_RE.test(line) || /^(simple summary|abstract|keywords?)\b/i.test(line)) {
    return false;
  }
  if (line.length < 8 || line.length > 300) {
    return false;
  }

  // Typical: "Name Name 1, Name Name 2 and Name Name 1,*"
  if (/\d/.test(line) && /\b(?:and|&)\b/i.test(line)) {
    return true;
  }
  return (
    /^[A-ZÀ-ÖØ-Þ]/.test(line) &&
    /\d/.test(line) &&
    /[A-Za-zÀ-ÖØ-öø-ÿ]{2,}\s+[A-Za-zÀ-ÖØ-öø-ÿ]{2,}/.test(line) &&
    !looksLikeAffiliation(line)
  );
}

function normalizeAuthorLine(line: string): string {
  return line
    .replace(/\s+/g, " ")
    .replace(/\s+,/g, ",")
    .replace(/,\s*\*/g, "*")
    .replace(/\s+\*/g, "*")
    .trim();
}

function cleanProse(value: string | undefined): string | undefined {
  if (!value) {
    return undefined;
  }
  const cleaned = value.replace(/\s+/g, " ").trim();
  return cleaned.length > 0 ? cleaned : undefined;
}

function normalizeComparable(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, "");
}
