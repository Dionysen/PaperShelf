import * as vscode from "vscode";
import type { BibliographicRecord } from "./bibliographicRecord";
import { bibliographicFromExtractMarkdown } from "./extractMarkdownMeta";
import { getExtractUri, readManifest, type PaperManifest } from "../paper/bundle";
import { splitFrontmatter } from "../translate/chunkMarkdown";

export { bibliographicFromExtractMarkdown } from "./extractMarkdownMeta";

export async function readExtractBibliography(
  bundleDir: vscode.Uri,
  manifest?: PaperManifest,
): Promise<BibliographicRecord | undefined> {
  const m = manifest ?? (await readManifest(bundleDir));
  const extractUri = getExtractUri(bundleDir, m);
  try {
    const raw = Buffer.from(await vscode.workspace.fs.readFile(extractUri)).toString("utf8");
    return bibliographicFromExtractMarkdown(raw);
  } catch {
    return undefined;
  }
}

export async function syncManifestToExtract(
  bundleDir: vscode.Uri,
  manifest: PaperManifest,
): Promise<boolean> {
  const extractUri = getExtractUri(bundleDir, manifest);
  let markdown: string;
  try {
    markdown = Buffer.from(await vscode.workspace.fs.readFile(extractUri)).toString("utf8");
  } catch {
    return false;
  }

  const { frontmatter, body } = splitFrontmatter(markdown);
  if (frontmatter === undefined) {
    return false;
  }
  const block = frontmatter;
  const lines = block.length ? block.split(/\r?\n/) : [];
  const map = new Map<string, string>();
  for (const line of lines) {
    const idx = line.indexOf(":");
    if (idx === -1) {
      continue;
    }
    map.set(line.slice(0, idx).trim().toLowerCase(), line.slice(idx + 1).trim());
  }

  const setJson = (key: string, value: string | undefined): void => {
    if (!value?.trim()) {
      map.delete(key);
      return;
    }
    map.set(key, JSON.stringify(value.trim()));
  };

  setJson("title", manifest.title ?? manifest.displayName);
  setJson("authors", manifest.authors);
  if (manifest.keywords?.length) {
    map.set("keywords", JSON.stringify(manifest.keywords));
  }

  const preservedOrder = ["source", "extractedat", "pages", "title", "authors", "keywords"];
  const ordered: string[] = [];
  const used = new Set<string>();
  for (const key of preservedOrder) {
    if (map.has(key)) {
      ordered.push(`${frontmatterKeyName(key)}: ${map.get(key)}`);
      used.add(key);
    }
  }
  for (const [key, value] of map) {
    if (used.has(key)) {
      continue;
    }
    ordered.push(`${frontmatterKeyName(key)}: ${value}`);
  }

  const nextFm = ordered.join("\n");
  let nextBody = body;
  if (manifest.title?.trim()) {
    nextBody = nextBody.replace(/^#\s+.+$/m, `# ${manifest.title.trim()}`);
  }
  if (manifest.authors?.trim() && /^\*\*Authors:\*\*/m.test(nextBody)) {
    nextBody = nextBody.replace(/^\*\*Authors:\*\*\s*.+$/m, `**Authors:** ${manifest.authors.trim()}`);
  }

  const next = `---\n${nextFm}\n---\n\n${nextBody}`;
  if (next === markdown) {
    return false;
  }
  await vscode.workspace.fs.writeFile(extractUri, Buffer.from(next, "utf8"));
  return true;
}

function frontmatterKeyName(lower: string): string {
  if (lower === "extractedat") {
    return "extractedAt";
  }
  if (lower === "simplesummary") {
    return "simpleSummary";
  }
  return lower;
}
