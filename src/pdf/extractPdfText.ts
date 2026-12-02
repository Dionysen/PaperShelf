export interface ExtractedPage {
  num: number;
  text: string;
}

export interface ExtractedPdfText {
  pages: ExtractedPage[];
  total: number;
}

type PdfWorkerModule = {
  CanvasFactory: new () => unknown;
  getData: () => string;
};

type PdfParseCtor = {
  new (options: { data: Uint8Array; CanvasFactory: unknown }): {
    getText(): Promise<{ pages: Array<{ num: number; text: string }>; total: number }>;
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
 * Extract text from a PDF buffer.
 * Loads `pdf-parse/worker` before `pdf-parse` so Electron/Cursor hosts get DOMMatrix + workerSrc.
 */
export async function extractPdfText(data: Uint8Array): Promise<ExtractedPdfText> {
  const { PDFParse, CanvasFactory } = loadPdfRuntime();
  const parser = new PDFParse({ data, CanvasFactory });
  try {
    const result = await parser.getText();
    return {
      pages: result.pages.map((page) => ({ num: page.num, text: page.text })),
      total: result.total,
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
}): string {
  const frontmatter = [
    "---",
    `source: ${JSON.stringify(options.source)}`,
    `extractedAt: ${JSON.stringify(options.extractedAt)}`,
    `pages: ${options.total}`,
    "---",
  ].join("\n");

  const body =
    options.pages.length === 0
      ? "_(no pages)_"
      : options.pages
          .map((page) => {
            const text = page.text.trim();
            return `## Page ${page.num}\n\n${text.length > 0 ? text : "_(no text)_"}`;
          })
          .join("\n\n");

  return `${frontmatter}\n\n${body}\n`;
}
