import { pageHasFigureCaption } from "./figurePlacement";

export interface ExtractedFigure {
  page: number;
  index: number;
  width: number;
  height: number;
  source: "embedded" | "screenshot";
  data: Uint8Array;
  fileName: string;
}

const MIN_EMBEDDED_SIDE = 100;

type ImageCapableParser = {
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
};

/**
 * Prefer embedded bitmaps on caption pages; screenshot only when a
 * "Figure N." caption page has no usable embedded image.
 */
export async function extractPdfFigures(
  parser: ImageCapableParser,
  pageTexts: Array<{ num: number; text: string }>,
): Promise<ExtractedFigure[]> {
  const captionPages = new Set(
    pageTexts.filter((page) => pageHasFigureCaption(page.text)).map((page) => page.num),
  );

  const imageResult = await parser.getImage({
    imageBuffer: true,
    imageDataUrl: false,
    imageThreshold: MIN_EMBEDDED_SIDE,
  });

  const figures: ExtractedFigure[] = [];
  const embeddedCountByPage = new Map<number, number>();

  for (const page of imageResult.pages) {
    if (!captionPages.has(page.pageNumber)) {
      continue;
    }

    let index = 0;
    for (const image of page.images) {
      if (!image.data || !isSubstantialImage(image.width, image.height)) {
        continue;
      }
      index += 1;
      embeddedCountByPage.set(page.pageNumber, index);
      figures.push({
        page: page.pageNumber,
        index,
        width: image.width,
        height: image.height,
        source: "embedded",
        data: image.data,
        fileName: `p${page.pageNumber}_${index}.png`,
      });
    }
  }

  const screenshotPages = [...captionPages].filter(
    (pageNum) => (embeddedCountByPage.get(pageNum) ?? 0) === 0,
  );

  if (screenshotPages.length > 0) {
    const shots = await parser.getScreenshot({
      partial: screenshotPages.sort((a, b) => a - b),
      imageBuffer: true,
      imageDataUrl: false,
      scale: 1.5,
    });

    for (const shot of shots.pages) {
      if (!shot.data) {
        continue;
      }
      figures.push({
        page: shot.pageNumber,
        index: 1,
        width: Math.round(shot.width),
        height: Math.round(shot.height),
        source: "screenshot",
        data: shot.data,
        fileName: `p${shot.pageNumber}_screenshot.png`,
      });
    }
  }

  return figures.sort((a, b) => a.page - b.page || a.index - b.index);
}

function isSubstantialImage(width: number, height: number): boolean {
  const minSide = Math.min(width, height);
  const area = width * height;
  return minSide >= MIN_EMBEDDED_SIDE && area >= 20_000;
}
