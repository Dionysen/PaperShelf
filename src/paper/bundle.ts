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
  extract?: typeof EXTRACT_FILE;
  assetsDir?: typeof ASSETS_DIR;
  translations?: Record<string, string>;
  extractedAt?: string;
}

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

  const manifest: PaperManifest = {
    version: 1,
    id,
    pdf: rel,
    displayName: path.basename(pdfUri.fsPath, path.extname(pdfUri.fsPath)),
    assetsDir: ASSETS_DIR,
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

export function getExtractUri(bundleDir: vscode.Uri): vscode.Uri {
  return vscode.Uri.joinPath(bundleDir, EXTRACT_FILE);
}

export function getAssetsUri(bundleDir: vscode.Uri): vscode.Uri {
  return vscode.Uri.joinPath(bundleDir, ASSETS_DIR);
}

export function getTranslationUri(bundleDir: vscode.Uri, suffix: string): vscode.Uri {
  const clean = suffix.replace(/^\./, "");
  return vscode.Uri.joinPath(bundleDir, `${clean}.md`);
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
    const extractUri = getExtractUri(bundleDir);
    try {
      await vscode.workspace.fs.stat(extractUri);
      return extractUri;
    } catch {
      const legacy = await legacyExtractUri(pdfUri);
      return legacy ?? pdfUri;
    }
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
  try {
    const raw = Buffer.from(await vscode.workspace.fs.readFile(getExtractUri(bundleDir))).toString("utf8");
    return parseTitleFromMarkdown(raw);
  } catch {
    return undefined;
  }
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
  try {
    await vscode.workspace.fs.stat(getExtractUri(bundleDir));
    hasExtract = true;
  } catch {
    hasExtract = false;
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

  return { hasExtract, translationSuffixes, title };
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

