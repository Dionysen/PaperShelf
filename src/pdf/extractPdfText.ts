import { extractPdfFigures, type ExtractedFigure } from "./extractPdfFigures";
import { formatPaperMarkdown } from "./paperMarkdown";
import { normalizeOutline, type OutlineNode } from "./outline";
import { reflowPdfText } from "./reflowPdfText";

export interface ExtractedPage {
  num: number;
  text: string;
}

export interface PaperInfo {
  title?: string;
  authors?: string;
  affiliations: string[];
  correspondence?: string;
  simpleSummary?: string;
  abstract?: string;
  keywords: string[];
  outline: OutlineNode[];
}

export interface ExtractedPdfText {
  pages: ExtractedPage[];
  total: number;
  info: PaperInfo;
  figures: ExtractedFigure[];
  /** Raw PDF document metadata from pdf-parse getInfo(). */
  pdfInfo?: Record<string, unknown>;
}

export type { ExtractedFigure };

type PdfWorkerModule = {
  CanvasFactory: new () => unknown;
  getData: () => string;
};

type PdfParseCtor = {
  new (options: { data: Uint8Array; CanvasFactory: unknown }): {
    getText(params?: { pageJoiner?: string }): Promise<{
      pages: Array<{ num: number; text: string }>;
      total: number;
    }>;
    getInfo(): Promise<{
      total: number;
      info?: Record<string, unknown>;
      outline?: unknown;
    }>;
    getImage(params?: {
      imageBuffer?: boolean;
      imageDataUrl?: boolean;
      imageThreshold?: number;
    }): Promise<{
      pages: Array<{
        pageNumber: number;
        images: Array<{
          data?: Uint8Array;
          width: number;
          height: number;
          name?: string;
        }>;
      }>;
    }>;
    getScreenshot(params?: {
      partial?: number[];
      imageBuffer?: boolean;
      imageDataUrl?: boolean;
      scale?: number;
    }): Promise<{
      pages: Array<{
        pageNumber: number;
        width: number;
        height: number;
        data?: Uint8Array;
      }>;
    }>;
    destroy(): Promise<void>;
  };
  setWorker(workerSrc?: string): string;
};

type PdfParseModule = {
  PDFParse: PdfParseCtor;
};

let pdfRuntime: { PDFParse: PdfParseCtor; CanvasFactory: new () => unknown } | undefined;

function loadPdfRuntime(): { PDFParse: PdfParseCtor; CanvasFactory: new () => unknown } {
  if (pdfRuntime) {
    return pdfRuntime;
  }

  // Worker first: Cursor's extension host lacks process.getBuiltinModule, so pdfjs cannot self-polyfill.
  const worker = require("pdf-parse/worker") as PdfWorkerModule;
  const { PDFParse } = require("pdf-parse") as PdfParseModule;

  // getData() returns a data: URL. getPath() is a raw Windows path and breaks the ESM loader.
  PDFParse.setWorker(worker.getData());

  pdfRuntime = { PDFParse, CanvasFactory: worker.CanvasFactory };
  return pdfRuntime;
}

/**
 * Extract text, outline/info, and figures (embedded images + screenshot fallback).
 */
export async function extractPdfText(data: Uint8Array): Promise<ExtractedPdfText> {
  const { PDFParse, CanvasFactory } = loadPdfRuntime();
  const parser = new PDFParse({ data, CanvasFactory });
  try {
    // Sequential: pdf-parse worker cannot handle concurrent ops on one parser.
    const infoResult = await parser.getInfo();
    const textResult = await parser.getText({ pageJoiner: "" });
    const pages = textResult.pages.map((page) => ({
      num: page.num,
      text: reflowPdfText(page.text),
    }));
    const figures = await extractPdfFigures(parser, pages);

    return {
      pages,
      total: textResult.total,
      info: normalizePaperInfo(infoResult.info, infoResult.outline),
      figures,
      pdfInfo: infoResult.info,
    };
  } finally {
    await parser.destroy();
  }
}

export function formatExtractedMarkdown(options: {
  source: string;
  extractedAt: string;
  pages: ExtractedPage[];
  total: number;
  info: PaperInfo;
  figures?: Array<{
    page: number;
    index: number;
    source: "embedded" | "screenshot";
    relPath: string;
    width: number;
    height: number;
  }>;
}): string {
  return formatPaperMarkdown(options);
}

function normalizePaperInfo(
  info: Record<string, unknown> | undefined,
  outline: unknown,
): PaperInfo {
  const title = asCleanString(info?.Title);
  const authorsRaw = asCleanString(info?.Author);
  const abstract = asCleanString(info?.Subject);
  const keywords = asCleanString(info?.Keywords)
    ?.split(/[;|]/)
    .map((part) => part.trim())
    .filter(Boolean) ?? [];

  return {
    title,
    authors: isPlaceholderAuthor(authorsRaw) ? undefined : authorsRaw,
    affiliations: [],
    correspondence: undefined,
    simpleSummary: undefined,
    abstract,
    keywords,
    outline: normalizeOutline(outline),
  };
}

function asCleanString(value: unknown): string | undefined {
  if (typeof value !== "string") {
    return undefined;
  }
  const trimmed = value.replace(/\s+/g, " ").trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function isPlaceholderAuthor(authors: string | undefined): boolean {
  if (!authors) {
    return true;
  }
  return /firstname\s+lastname/i.test(authors);
}
