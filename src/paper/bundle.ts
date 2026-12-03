import { createHash } from "crypto";
import * as path from "path";
import * as vscode from "vscode";
import { getMetadataUriFor, getWorkspaceFolderFor } from "../config";

export const MANIFEST_FILE = "manifest.json";
export const EXTRACT_FILE = "extract.md";
export const ASSETS_DIR = "assets";

export interface PaperManifest {
  version: 1;
  id: string;
  /** Workspace-relative POSIX path to the PDF. */
  pdf: string;
  displayName: string;
  /** Paper title from extract frontmatter / PDF metadata. */
  title?: string;
  /** Bundle-relative markdown file for extraction, e.g. "Paper Title.md". */
  extract?: string;
  assetsDir?: typeof ASSETS_DIR;
  translations?: Record<string, string>;
  extractedAt?: string;
  /** User-defined shelf category (e.g. project / topic). */
  category?: string;
  /** User-defined tags. */
  tags?: string[];
  authors?: string;
  keywords?: string[];
  year?: string;
  doi?: string;
  journal?: string;
  volume?: string;
  issue?: string;
  pages?: string;
  publisher?: string;
  url?: string;
  abstract?: string;
  citeKey?: string;
  addedAt?: string;
  modifiedAt?: string;
  readStatus?: "unread" | "reading" | "read";
  rating?: number;
  favorite?: boolean;
}

export type ReadStatus = NonNullable<PaperManifest["readStatus"]>;

/** Saved in workspaceState: `pdf` | `extract` | language file suffix e.g. `zh`. */
export type LastVariantKey = "pdf" | "extract" | string;

export function paperShortId(workspaceFolder: vscode.WorkspaceFolder, pdfUri: vscode.Uri): string {
  const rel = toPosixRelative(workspaceFolder.uri, pdfUri);
  return createHash("sha256").update(rel, "utf8").digest("hex").slice(0, 12);
}

export function pdfRelativePath(pdfUri: vscode.Uri): string | undefined {
  const folder = getWorkspaceFolderFor(pdfUri);
  if (!folder) {
    return undefined;
  }
  return toPosixRelative(folder.uri, pdfUri);
}

export function resolvePdfUri(relativePdf: string, workspaceFolder: vscode.WorkspaceFolder): vscode.Uri {
  return vscode.Uri.joinPath(workspaceFolder.uri, ...relativePdf.split("/").filter(Boolean));
}

export async function getBundleDirForPdf(pdfUri: vscode.Uri): Promise<vscode.Uri | undefined> {
  const folder = getWorkspaceFolderFor(pdfUri);
  const metaRoot = getMetadataUriFor(pdfUri);
  if (!folder || !metaRoot) {
    return undefined;
  }
  const id = paperShortId(folder, pdfUri);
  return vscode.Uri.joinPath(metaRoot, id);
}

export async function readManifest(bundleDir: vscode.Uri): Promise<PaperManifest | undefined> {
  const manifestUri = vscode.Uri.joinPath(bundleDir, MANIFEST_FILE);
  try {
    const raw = Buffer.from(await vscode.workspace.fs.readFile(manifestUri)).toString("utf8");
    return JSON.parse(raw) as PaperManifest;
  } catch {
    return undefined;
  }
}

export async function writeManifest(bundleDir: vscode.Uri, manifest: PaperManifest): Promise<void> {
  await vscode.workspace.fs.createDirectory(bundleDir);
  const manifestUri = vscode.Uri.joinPath(bundleDir, MANIFEST_FILE);
  const payload = `${JSON.stringify(manifest, null, 2)}\n`;
  await vscode.workspace.fs.writeFile(manifestUri, Buffer.from(payload, "utf8"));
}

/**
 * Move bundle storage when the PDF path changes (short id is derived from relative path).
 */
export async function relocateBundleForPdfRename(
  oldPdfUri: vscode.Uri,
  newPdfUri: vscode.Uri,
  manifest: PaperManifest,
): Promise<{ bundleDir: vscode.Uri; manifest: PaperManifest }> {
  const folder = getWorkspaceFolderFor(newPdfUri);
  if (!folder) {
    throw new Error("PDF must belong to a workspace folder.");
  }

  const oldBundleDir = await getBundleDirForPdf(oldPdfUri);
  const newBundleDir = await getBundleDirForPdf(newPdfUri);
  if (!oldBundleDir || !newBundleDir) {
    throw new Error("Could not resolve bundle directories.");
  }

  const newRel = pdfRelativePath(newPdfUri);
  if (!newRel) {
    throw new Error("Could not resolve new PDF path.");
  }

  manifest.pdf = newRel;
  manifest.id = paperShortId(folder, newPdfUri);
  manifest.displayName = path.basename(newPdfUri.fsPath, path.extname(newPdfUri.fsPath));

  if (oldBundleDir.toString() === newBundleDir.toString()) {
    await writeManifest(oldBundleDir, manifest);
    return { bundleDir: oldBundleDir, manifest };
  }

  await vscode.workspace.fs.rename(oldBundleDir, newBundleDir, { overwrite: false });
  await writeManifest(newBundleDir, manifest);
  return { bundleDir: newBundleDir, manifest };
}

export async function ensureManifest(pdfUri: vscode.Uri): Promise<
  | { bundleDir: vscode.Uri; manifest: PaperManifest; workspaceFolder: vscode.WorkspaceFolder }
  | undefined
> {
  const folder = getWorkspaceFolderFor(pdfUri);
  const bundleDir = await getBundleDirForPdf(pdfUri);
  const rel = pdfRelativePath(pdfUri);
  if (!folder || !bundleDir || !rel) {
    return undefined;
  }

  const id = paperShortId(folder, pdfUri);
  const existing = await readManifest(bundleDir);
  if (existing && existing.pdf === rel) {
    return { bundleDir, manifest: existing, workspaceFolder: folder };
  }

  const now = new Date().toISOString();
  const manifest: PaperManifest = {
    version: 1,
    id,
    pdf: rel,
    displayName: path.basename(pdfUri.fsPath, path.extname(pdfUri.fsPath)),
    assetsDir: ASSETS_DIR,
    addedAt: now,
    modifiedAt: now,
    readStatus: "unread",
  };
  await writeManifest(bundleDir, manifest);
  return { bundleDir, manifest, workspaceFolder: folder };
}

export async function findPdfForDocument(uri: vscode.Uri): Promise<vscode.Uri | undefined> {
  if (uri.fsPath.toLowerCase().endsWith(".pdf")) {
    return uri;
  }

  const folder = getWorkspaceFolderFor(uri);
  const metaRoot = folder ? getMetadataUriFor(folder.uri) : undefined;
  if (!folder || !metaRoot) {
    return undefined;
  }

  const relToMeta = path.relative(metaRoot.fsPath, path.dirname(uri.fsPath));
  const id = relToMeta.split(path.sep)[0];
  if (!id || id.includes("..") || id === ".") {
    return undefined;
  }

  const bundleDir = vscode.Uri.joinPath(metaRoot, id);
  const manifest = await readManifest(bundleDir);
  if (!manifest?.pdf) {
    return undefined;
  }
  return resolvePdfUri(manifest.pdf, folder);
}

export function getExtractFileName(manifest?: PaperManifest): string {
  return manifest?.extract?.trim() || EXTRACT_FILE;
}

export function getExtractUri(bundleDir: vscode.Uri, manifest?: PaperManifest): vscode.Uri {
  return vscode.Uri.joinPath(bundleDir, getExtractFileName(manifest));
}

export function getAssetsUri(bundleDir: vscode.Uri): vscode.Uri {
  return vscode.Uri.joinPath(bundleDir, ASSETS_DIR);
}

export function getTranslationFileName(
  suffix: string,
  manifest?: PaperManifest,
  stemFallback?: string,
): string {
  const clean = suffix.replace(/^\./, "");
  const fromManifest = manifest?.translations?.[clean];
  if (fromManifest) {
    return fromManifest;
  }
  const stem =
    (manifest?.extract && path.basename(manifest.extract, path.extname(manifest.extract))) ||
    stemFallback ||
    "extract";
  return `${stem}.${clean}.md`;
}

export function getTranslationUri(
  bundleDir: vscode.Uri,
  suffix: string,
  manifest?: PaperManifest,
  stemFallback?: string,
): vscode.Uri {
  return vscode.Uri.joinPath(
    bundleDir,
    getTranslationFileName(suffix, manifest, stemFallback),
  );
}

export async function resolveVariantUri(
  pdfUri: vscode.Uri,
  variant: LastVariantKey,
): Promise<vscode.Uri | undefined> {
  if (variant === "pdf") {
    return pdfUri;
  }

  const bundleDir = await getBundleDirForPdf(pdfUri);
  if (!bundleDir) {
    return variant === "extract" ? undefined : pdfUri;
  }

  const manifest = await readManifest(bundleDir);
  if (variant === "extract") {
    const candidates = [
      manifest?.extract,
      EXTRACT_FILE,
    ].filter((name): name is string => Boolean(name?.trim()));
    for (const name of candidates) {
      const extractUri = vscode.Uri.joinPath(bundleDir, name);
      try {
        await vscode.workspace.fs.stat(extractUri);
        return extractUri;
      } catch {
        // try next
      }
    }
    const legacy = await legacyExtractUri(pdfUri);
    return legacy ?? pdfUri;
  }

  const fileName = manifest?.translations?.[variant];
  if (!fileName) {
    return pdfUri;
  }
  const target = vscode.Uri.joinPath(bundleDir, fileName);
  try {
    await vscode.workspace.fs.stat(target);
    return target;
  } catch {
    return pdfUri;
  }
}

export interface BundleSummary {
  hasExtract: boolean;
  translationSuffixes: string[];
  title?: string;
  category?: string;
  tags: string[];
  authors?: string;
  keywords: string[];
  year?: string;
  doi?: string;
  journal?: string;
  volume?: string;
  issue?: string;
  pages?: string;
  abstract?: string;
  citeKey?: string;
  addedAt?: string;
  modifiedAt?: string;
  readStatus?: ReadStatus;
  rating?: number;
  favorite?: boolean;
}

export function parseTitleFromMarkdown(markdown: string): string | undefined {
  const fenced = markdown.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!fenced) {
    return undefined;
  }
  const line = fenced[1].split(/\r?\n/).find((row) => /^title\s*:/.test(row));
  if (!line) {
    return undefined;
  }
  const raw = line.replace(/^title\s*:/, "").trim();
  if (!raw) {
    return undefined;
  }
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (typeof parsed === "string" && parsed.trim()) {
      return parsed.trim();
    }
  } catch {
    // plain unquoted value
  }
  const unquoted = raw.replace(/^["']|["']$/g, "").trim();
  return unquoted.length > 0 ? unquoted : undefined;
}

export async function readTitleFromExtract(bundleDir: vscode.Uri): Promise<string | undefined> {
  const manifest = await readManifest(bundleDir);
  const names = [manifest?.extract, EXTRACT_FILE].filter((name): name is string => Boolean(name?.trim()));
  for (const name of names) {
    try {
      const raw = Buffer.from(
        await vscode.workspace.fs.readFile(vscode.Uri.joinPath(bundleDir, name)),
      ).toString("utf8");
      const title = parseTitleFromMarkdown(raw);
      if (title) {
        return title;
      }
    } catch {
      // try next
    }
  }
  return undefined;
}

export async function readTitleFromMarkdownFile(markdownUri: vscode.Uri): Promise<string | undefined> {
  try {
    const raw = Buffer.from(await vscode.workspace.fs.readFile(markdownUri)).toString("utf8");
    return parseTitleFromMarkdown(raw);
  } catch {
    return undefined;
  }
}

export async function summarizeBundle(bundleDir: vscode.Uri): Promise<BundleSummary> {
  const manifest = await readManifest(bundleDir);
  let hasExtract = false;
  const extractNames = [manifest?.extract, EXTRACT_FILE].filter((name): name is string =>
    Boolean(name?.trim()),
  );
  for (const name of extractNames) {
    try {
      await vscode.workspace.fs.stat(vscode.Uri.joinPath(bundleDir, name));
      hasExtract = true;
      break;
    } catch {
      // try next
    }
  }

  const translationSuffixes: string[] = [];
  if (manifest?.translations) {
    for (const [suffix, fileName] of Object.entries(manifest.translations)) {
      try {
        await vscode.workspace.fs.stat(vscode.Uri.joinPath(bundleDir, fileName));
        translationSuffixes.push(suffix);
      } catch {
        // skip missing
      }
    }
  }

  let title = manifest?.title?.trim();
  if (!title && hasExtract) {
    title = await readTitleFromExtract(bundleDir);
    if (title && manifest) {
      manifest.title = title;
      await writeManifest(bundleDir, manifest);
    }
  }

  return summaryFromManifest(manifest, {
    hasExtract,
    translationSuffixes,
    title,
  });
}

export function summaryFromManifest(
  manifest: PaperManifest | undefined,
  base: Pick<BundleSummary, "hasExtract" | "translationSuffixes" | "title">,
): BundleSummary {
  return {
    ...base,
    category: manifest?.category?.trim() || undefined,
    tags: normalizeTags(manifest?.tags),
    authors: manifest?.authors?.trim() || undefined,
    keywords: manifest?.keywords ?? [],
    year: manifest?.year?.trim() || undefined,
    doi: manifest?.doi?.trim() || undefined,
    journal: manifest?.journal?.trim() || undefined,
    volume: manifest?.volume?.trim(),
    issue: manifest?.issue?.trim(),
    pages: manifest?.pages?.trim(),
    abstract: manifest?.abstract?.trim(),
    citeKey: manifest?.citeKey?.trim() || undefined,
    addedAt: manifest?.addedAt,
    modifiedAt: manifest?.modifiedAt,
    readStatus: manifest?.readStatus,
    rating: clampRating(manifest?.rating),
    favorite: manifest?.favorite === true,
  };
}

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

export function touchManifestModified(manifest: PaperManifest): void {
  manifest.modifiedAt = new Date().toISOString();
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

export function applyPaperInfoToManifest(
  manifest: PaperManifest,
  info: { title?: string; authors?: string; keywords?: string[]; abstract?: string },
): void {
  if (info.title?.trim()) {
    manifest.title = info.title.trim();
  }
  if (info.authors?.trim()) {
    manifest.authors = info.authors.trim();
  }
  if (info.keywords?.length) {
    manifest.keywords = info.keywords.map((k) => k.trim()).filter(Boolean);
  }
  const abs = info.abstract?.trim();
  if (abs) {
    manifest.abstract = abs;
  }
  touchManifestModified(manifest);
}

export function formatBundleDescription(summary: BundleSummary | undefined): string | undefined {
  if (!summary) {
    return undefined;
  }
  const parts: string[] = [];
  if (summary.hasExtract) {
    parts.push("MD");
  }
  for (const suffix of summary.translationSuffixes) {
    parts.push(suffix);
  }
  return parts.length ? parts.join(" · ") : undefined;
}

/** Legacy flat layout: metadataDir/<stem>.md next to PDF basename. */
export async function legacyExtractUri(pdfUri: vscode.Uri): Promise<vscode.Uri | undefined> {
  const metaRoot = getMetadataUriFor(pdfUri);
  if (!metaRoot) {
    return undefined;
  }
  const stem = path.basename(pdfUri.fsPath, path.extname(pdfUri.fsPath));
  const candidate = vscode.Uri.joinPath(metaRoot, `${stem}.md`);
  try {
    await vscode.workspace.fs.stat(candidate);
    return candidate;
  } catch {
    return undefined;
  }
}

function toPosixRelative(root: vscode.Uri, file: vscode.Uri): string {
  return path.relative(root.fsPath, file.fsPath).split(path.sep).join("/");
}

