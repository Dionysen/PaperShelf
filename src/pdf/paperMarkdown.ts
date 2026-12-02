import { parseAndStripFrontMatter } from "./frontMatter";
import type { ExtractedPage, PaperInfo } from "./extractPdfText";
import {
  assignFiguresToCaptions,
  weaveFiguresIntoContent,
  type FigureAsset,
} from "./figurePlacement";
import { formatOutlineAsMarkdown, promoteOutlineHeadings } from "./outline";
import { mergeReflowedPages } from "./reflowPdfText";

const CITATION_RE = /\[(\s*\d+(?:\s*[,;–\-]\s*\d+)*\s*)\]/g;
const REF_SPLIT_RE = /(?:^|\s)(\d+)\.\s+(?=[A-ZÀ-ÖØ-Þ])/g;
const PAGE_HEADER_RE =
  /(?:^|\n)(?:Biology|Nature|Science|Cell|PLoS|Frontiers|IEEE|ACM)[^\n]{0,80}\d+\s+of\s+\d+\s*(?=\n|$)/gi;

export function formatPaperMarkdown(options: {
  source: string;
  extractedAt: string;
  pages: ExtractedPage[];
  total: number;
  info: PaperInfo;
  figures?: FigureAsset[];
}): string {
  const joined = mergeReflowedPages(
    options.pages.map((page) => page.text.trim()).filter((text) => text.length > 0),
  );

  const { body, references } = splitBodyAndReferences(joined);
  const title = options.info.title?.trim() || guessTitle(body) || "Untitled paper";
  const front = parseAndStripFrontMatter(body, title);
  const info = mergePaperInfo(options.info, front);

  const placements = assignFiguresToCaptions(options.pages, options.figures ?? []);
  const linkedBody = linkCitations(
    weaveFiguresIntoContent(
      promoteOutlineHeadings(stripRunningHeaders(front.content), info.outline),
      placements,
    ),
  );
  const outlineMarkdown = formatOutlineAsMarkdown(info.outline);

  const frontmatter = [
    "---",
    `source: ${JSON.stringify(options.source)}`,
    `extractedAt: ${JSON.stringify(options.extractedAt)}`,
    `pages: ${options.total}`,
    `title: ${JSON.stringify(title)}`,
    info.authors ? `authors: ${JSON.stringify(info.authors)}` : undefined,
    info.affiliations.length > 0
      ? `affiliations:\n${info.affiliations.map((item) => `  - ${JSON.stringify(item)}`).join("\n")}`
      : undefined,
    info.correspondence ? `correspondence: ${JSON.stringify(info.correspondence)}` : undefined,
    info.simpleSummary ? `simpleSummary: ${JSON.stringify(info.simpleSummary)}` : undefined,
    info.keywords.length > 0 ? `keywords: ${JSON.stringify(info.keywords)}` : undefined,
    "---",
  ]
    .filter((line): line is string => Boolean(line))
    .join("\n");

  const sections: string[] = [`# ${title}`];

  if (info.authors) {
    sections.push(`**Authors:** ${info.authors}`);
  }

  if (info.affiliations.length > 0) {
    sections.push(
      `**Affiliations:**\n${info.affiliations.map((item) => `- ${item}`).join("\n")}`,
    );
  }

  if (info.correspondence) {
    sections.push(`**Correspondence:** ${info.correspondence}`);
  }

  if (info.keywords.length > 0) {
    sections.push(`**Keywords:** ${info.keywords.join("; ")}`);
  }

  if (outlineMarkdown) {
    sections.push(`## Contents\n\n${outlineMarkdown}`);
  }

  if (info.simpleSummary) {
    sections.push(`## Simple Summary\n\n${info.simpleSummary}`);
  }

  if (info.abstract) {
    sections.push(`## Abstract\n\n${info.abstract}`);
  }

  // With outline headings promoted to ##/###, avoid an extra Content wrapper.
  if (info.outline.length > 0) {
    sections.push(linkedBody || "_(no text)_");
  } else {
    sections.push(`## Content\n\n${linkedBody || "_(no text)_"}`);
  }

  if (references.length > 0) {
    sections.push(`## References\n\n${formatReferenceList(references)}`);
  }

  return `${frontmatter}\n\n${sections.join("\n\n")}\n`;
}

function mergePaperInfo(
  base: PaperInfo,
  front: ReturnType<typeof parseAndStripFrontMatter>,
): PaperInfo {
  return {
    title: base.title,
    authors: front.authors ?? base.authors,
    affiliations: front.affiliations.length > 0 ? front.affiliations : base.affiliations,
    correspondence: front.correspondence ?? base.correspondence,
    simpleSummary: front.simpleSummary ?? base.simpleSummary,
    abstract: base.abstract ?? front.abstract,
    keywords: base.keywords.length > 0 ? base.keywords : front.keywords,
    outline: base.outline,
  };
}

export function linkCitations(text: string): string {
  return text.replace(CITATION_RE, (match, inner: string, offset: number, source: string) => {
    if (source[offset + match.length] === "(") {
      return match;
    }

    const pieces: string[] = [];
    let last = 0;
    const tokenRe = /(\d+)|([,;–\-]+\s*|\s+)/g;
    let token: RegExpExecArray | null;
    while ((token = tokenRe.exec(inner)) !== null) {
      if (token.index > last) {
        pieces.push(inner.slice(last, token.index));
      }
      if (token[1]) {
        pieces.push(`[${token[1]}](#ref-${token[1]})`);
      } else if (token[2]) {
        pieces.push(token[2]);
      }
      last = token.index + token[0].length;
    }
    if (last < inner.length) {
      pieces.push(inner.slice(last));
    }

    return pieces.join("").trim();
  });
}

export function splitBodyAndReferences(text: string): {
  body: string;
  references: Array<{ num: number; text: string }>;
} {
  const match = text.match(/(?:^|\n)(References|Bibliography|Literature Cited)\s*(?:\n|$)/i);
  if (!match || match.index === undefined) {
    return { body: text, references: [] };
  }

  const headingStart = match.index + (match[0].startsWith("\n") ? 1 : 0);
  const body = text.slice(0, headingStart).trim();
  const refsBlock = text.slice(headingStart + match[1].length).trim();
  return { body, references: parseReferenceEntries(refsBlock) };
}

export function parseReferenceEntries(refsBlock: string): Array<{ num: number; text: string }> {
  const flattened = refsBlock.replace(/\s+/g, " ").trim();
  if (!flattened) {
    return [];
  }

  const matches = [...flattened.matchAll(REF_SPLIT_RE)];
  if (matches.length === 0) {
    return [];
  }

  const entries: Array<{ num: number; text: string }> = [];
  for (let i = 0; i < matches.length; i += 1) {
    const current = matches[i];
    const num = Number(current[1]);
    const start = (current.index ?? 0) + current[0].length;
    const end = i + 1 < matches.length ? (matches[i + 1].index ?? flattened.length) : flattened.length;
    const text = flattened
      .slice(start, end)
      .replace(/\s*\[(?:CrossRef|PubMed|Google Scholar|Web of Science)\]\s*/gi, " ")
      .replace(/\s+/g, " ")
      .trim();
    if (Number.isFinite(num) && text.length > 0) {
      entries.push({ num, text });
    }
  }

  return entries;
}

function formatReferenceList(references: Array<{ num: number; text: string }>): string {
  return references
    .map((entry) => `${entry.num}. <a id="ref-${entry.num}"></a>${entry.text}`)
    .join("\n\n");
}

function stripRunningHeaders(text: string): string {
  return text
    .replace(PAGE_HEADER_RE, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function guessTitle(body: string): string | undefined {
  const line = body
    .split(/\n+/)
    .map((part) => part.trim())
    .find((part) => part.length >= 20 && part.length <= 200 && !/^(abstract|keywords)\b/i.test(part));
  return line;
}
