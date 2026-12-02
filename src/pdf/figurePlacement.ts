export interface FigureAsset {
  page: number;
  index: number;
  source: "embedded" | "screenshot";
  relPath: string;
  width: number;
  height: number;
}

export interface PlacedFigure extends FigureAsset {
  figureNumber: string;
  caption: string;
}

const CAPTION_LINE_RE = /^(Figure|Fig\.)\s*(\d+)\.(.*)$/i;

export function pageHasFigureCaption(text: string): boolean {
  return text
    .split(/\n+/)
    .some((line) => CAPTION_LINE_RE.test(line.trim()));
}

export function findFigureCaptions(pageText: string): Array<{ figureNumber: string; caption: string }> {
  const captions: Array<{ figureNumber: string; caption: string }> = [];
  for (const paragraph of pageText.split(/\n+/)) {
    const line = paragraph.trim();
    const match = line.match(CAPTION_LINE_RE);
    if (!match) {
      continue;
    }
    captions.push({
      figureNumber: match[2],
      caption: line.replace(/\s+/g, " ").trim(),
    });
  }
  return captions;
}

/**
 * Bind page images to "Figure N." captions on that page.
 * In-text mentions like "(Figure 1a–d)" are ignored.
 */
export function assignFiguresToCaptions(
  pages: Array<{ num: number; text: string }>,
  figures: FigureAsset[],
): PlacedFigure[] {
  const byPage = new Map<number, FigureAsset[]>();
  for (const figure of figures) {
    const list = byPage.get(figure.page) ?? [];
    list.push(figure);
    byPage.set(figure.page, list);
  }

  const placed: PlacedFigure[] = [];

  for (const page of pages) {
    const captions = findFigureCaptions(page.text);
    if (captions.length === 0) {
      continue;
    }

    const pageFigures = [...(byPage.get(page.num) ?? [])].sort(
      (a, b) => b.width * b.height - a.width * a.height,
    );
    if (pageFigures.length === 0) {
      continue;
    }

    if (captions.length === 1) {
      // One caption on the page: attach all substantial images (e.g. multi-panel embeds).
      for (const figure of pageFigures) {
        placed.push({
          ...figure,
          figureNumber: captions[0].figureNumber,
          caption: captions[0].caption,
        });
      }
      continue;
    }

    // Multiple captions: pair largest remaining image to each caption in order.
    for (let i = 0; i < captions.length; i += 1) {
      const figure = pageFigures[i];
      if (!figure) {
        break;
      }
      placed.push({
        ...figure,
        figureNumber: captions[i].figureNumber,
        caption: captions[i].caption,
      });
    }
  }

  return placed;
}

/** Insert images immediately before their matching caption paragraphs. */
export function weaveFiguresIntoContent(content: string, placements: PlacedFigure[]): string {
  if (placements.length === 0) {
    return content;
  }

  const remaining = [...placements];
  const paragraphs = content.split(/\n\n+/);

  const woven = paragraphs.map((paragraph) => {
    const line = paragraph.trim();
    if (!CAPTION_LINE_RE.test(line)) {
      return paragraph;
    }

    const normalized = normalizeCaption(line);
    const matches: PlacedFigure[] = [];
    for (let i = remaining.length - 1; i >= 0; i -= 1) {
      if (normalizeCaption(remaining[i].caption) === normalized) {
        matches.unshift(remaining[i]);
        remaining.splice(i, 1);
      }
    }

    if (matches.length === 0) {
      // Fallback: same figure number, first unused caption group.
      const num = line.match(CAPTION_LINE_RE)?.[2];
      if (num) {
        for (let i = remaining.length - 1; i >= 0; i -= 1) {
          if (remaining[i].figureNumber === num) {
            matches.unshift(remaining[i]);
            remaining.splice(i, 1);
          }
        }
      }
    }

    if (matches.length === 0) {
      return paragraph;
    }

    const images = matches
      .map(
        (figure) =>
          `![Figure ${figure.figureNumber}](${figure.relPath.replace(/\\/g, "/")})\n\n_Figure ${figure.figureNumber} · ${figure.width}×${figure.height} · ${figure.source}_`,
      )
      .join("\n\n");

    return `${images}\n\n${paragraph}`;
  });

  return woven.join("\n\n");
}

function normalizeCaption(value: string): string {
  return value.replace(/\s+/g, " ").trim().toLowerCase();
}
