const RUNNING_HEADER_RE =
  /^(?:Biology|Nature|Science|Cell|PLoS|Frontiers|IEEE|ACM)\b.{0,80}\d+\s+of\s+\d+\s*$/i;

/**
 * Rebuild paragraph flow from PDF visual lines.
 *
 * PDF extractors emit layout wraps as hard newlines. On justified academic pages,
 * soft-wrap lines stay near full width; real paragraph ends and headings are shorter
 * or match structural patterns.
 */
export function reflowPdfText(text: string): string {
  const rawLines = text.replace(/\r\n?/g, "\n").split("\n");
  const medianLen = medianLineLength(rawLines);
  const widthThreshold = Math.max(40, Math.floor(medianLen * 0.72));

  const paragraphs: string[] = [];
  let current = "";
  let lastLine = "";

  const flush = (): void => {
    const trimmed = current.trim();
    if (trimmed.length > 0) {
      paragraphs.push(trimmed);
    }
    current = "";
    lastLine = "";
  };

  for (const raw of rawLines) {
    const line = raw.trim();
    if (line.length === 0) {
      flush();
      continue;
    }

    if (current.length === 0) {
      current = line;
      lastLine = line;
      continue;
    }

    if (shouldStartNewParagraph(lastLine, line, widthThreshold)) {
      flush();
      current = line;
      lastLine = line;
      continue;
    }

    current = joinLines(current, line);
    lastLine = line;
  }

  flush();
  return paragraphs.join("\n\n");
}

/**
 * Stitch per-page reflowed text across page boundaries.
 * Continues a paragraph when the previous page ends mid-sentence and the next
 * page resumes with a lowercase continuation (common PDF page-break artifact).
 */
export function mergeReflowedPages(pages: string[]): string {
  const cleaned = pages
    .map((page) => stripLeadingRunningHeaders(page.trim()))
    .filter((page) => page.length > 0);

  if (cleaned.length === 0) {
    return "";
  }

  let merged = cleaned[0];
  for (let i = 1; i < cleaned.length; i += 1) {
    merged = stitchReflowedPages(merged, cleaned[i]);
  }
  return merged;
}

function stitchReflowedPages(previous: string, next: string): string {
  const prevParts = previous.split(/\n\n+/);
  const nextParts = next.split(/\n\n+/);
  const last = prevParts[prevParts.length - 1]?.trim() ?? "";
  const first = nextParts[0]?.trim() ?? "";

  if (last && first && shouldMergeAcrossPage(last, first)) {
    prevParts[prevParts.length - 1] = joinLines(last, first);
    return [...prevParts, ...nextParts.slice(1)].filter((part) => part.trim().length > 0).join("\n\n");
  }

  return `${previous}\n\n${next}`;
}

function shouldMergeAcrossPage(prevParagraph: string, nextParagraph: string): boolean {
  if (isBlockStart(nextParagraph) || isHeadingOnly(prevParagraph)) {
    return false;
  }

  // Captions / bullets should stay separate even after a page break.
  if (/^(figure|fig\.|table|algorithm|scheme)\b/i.test(nextParagraph) || /^[•·‣▪-]/.test(nextParagraph)) {
    return false;
  }

  const prev = prevParagraph.trim();
  const next = nextParagraph.trim();

  // Hyphenated word split across pages.
  if (/[A-Za-z]-$/.test(prev) && /^[a-z]/.test(next)) {
    return true;
  }

  // Mid-sentence page break: no sentence terminator, next continues in lowercase.
  if (!endsWithSentenceTerminator(prev) && /^[a-z]/.test(next)) {
    return true;
  }

  return false;
}

function endsWithSentenceTerminator(text: string): boolean {
  return /[.!?]["'”’)\]]*$/.test(text);
}

function stripLeadingRunningHeaders(text: string): string {
  const parts = text
    .split(/\n\n+/)
    .map((part) => part.trim())
    .filter((part) => part.length > 0);

  while (parts.length > 0 && RUNNING_HEADER_RE.test(parts[0])) {
    parts.shift();
  }

  return parts.join("\n\n");
}

function medianLineLength(lines: string[]): number {
  const lengths = lines
    .map((line) => line.trim().length)
    .filter((length) => length >= 20)
    .sort((a, b) => a - b);

  if (lengths.length === 0) {
    return 80;
  }

  const mid = Math.floor(lengths.length / 2);
  return lengths.length % 2 === 0
    ? Math.floor((lengths[mid - 1] + lengths[mid]) / 2)
    : lengths[mid];
}

function shouldStartNewParagraph(prevLine: string, next: string, widthThreshold: number): boolean {
  if (isBlockStart(next) || isHeadingOnly(prevLine)) {
    return true;
  }

  // Line-break hyphenation always continues the paragraph.
  if (/[A-Za-z]-$/.test(prevLine) && /^[A-Za-z]/.test(next)) {
    return false;
  }

  // Soft wrap: previous visual line is still near full column width.
  if (prevLine.length >= widthThreshold) {
    return false;
  }

  // Short previous visual line ≈ real paragraph/block boundary.
  return true;
}

function joinLines(prev: string, next: string): string {
  if (/[A-Za-z]-$/.test(prev) && /^[A-Za-z]/.test(next)) {
    // Soft syllable break: "back-" + "propagation" → "backpropagation"
    // Keep real compound hyphens broken at wrap: "sensorimotor-" + "to-transmodal"
    if (/^[a-z]{1,5}-/.test(next)) {
      return prev + next;
    }
    return prev.slice(0, -1) + next;
  }
  return `${prev} ${next}`;
}

function isBlockStart(line: string): boolean {
  if (
    /^(abstract|simple abstract|simple summary|keywords?|references|acknowledg(?:e)?ments|appendix|contents|supplementary materials?)\b/i.test(
      line,
    )
  ) {
    return true;
  }

  // Numbered section headings: "1. Introduction", "2.1 Methods"
  if (/^\d+(\.\d+)*\.?\s+[A-ZÀ-ÖØ-Þ]/.test(line) && line.length <= 90) {
    return true;
  }

  // Author correspondence / affiliation markers commonly sit on their own line.
  if (/^\*\s*Correspondence\b/i.test(line)) {
    return true;
  }

  return false;
}

function isHeadingOnly(line: string): boolean {
  if (/^(abstract|simple abstract|simple summary|keywords?)\s*:?\s*$/i.test(line)) {
    return true;
  }

  if (/^\d+(\.\d+)*\.?\s+\S/.test(line) && line.length <= 90) {
    return true;
  }

  if (/^\*\s*Correspondence\b/i.test(line) && line.length <= 120) {
    return true;
  }

  // Short title-like lines without sentence punctuation.
  if (line.length <= 60 && !/[.!?]$/.test(line) && /^[A-Z0-9]/.test(line)) {
    const words = line.split(/\s+/);
    if (words.length <= 10 && words.every((word) => !/^[a-z]/.test(word))) {
      return true;
    }
  }

  return false;
}
