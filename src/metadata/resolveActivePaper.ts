import * as path from "path";
import * as vscode from "vscode";
import { getWorkspaceFolderFor } from "../config";
import {
  ensureManifest,
  findPdfForDocument,
  getExtractUri,
  type PaperManifest,
} from "../paper/bundle";

export interface ActivePaperContext {
  pdfUri: vscode.Uri;
  pdfKey: string;
  pdfRelativePath: string;
  documentUri: vscode.Uri;
  documentLabel: string;
  manifest: PaperManifest;
  bundleDir: vscode.Uri;
}

export async function resolveActivePaperFromEditor(): Promise<ActivePaperContext | undefined> {
  const docUri = vscode.window.activeTextEditor?.document.uri;
  if (!docUri || docUri.scheme === "vscode-metadata") {
    return resolveFromTabFallback();
  }
  return resolvePaperForDocumentUri(docUri);
}

export async function resolvePaperByPdfKey(pdfKey: string): Promise<ActivePaperContext | undefined> {
  const fromEditor = await resolveActivePaperFromEditor();
  if (fromEditor?.pdfKey === pdfKey) {
    return fromEditor;
  }
  try {
    const pdfUri = vscode.Uri.parse(pdfKey);
    if (!pdfUri.fsPath.toLowerCase().endsWith(".pdf")) {
      return fromEditor?.pdfKey === pdfKey ? fromEditor : undefined;
    }
    const ensured = await ensureManifest(pdfUri);
    if (!ensured) {
      return undefined;
    }
    const folder = getWorkspaceFolderFor(pdfUri);
    const relativePath = folder
      ? posixRelative(folder.uri, pdfUri)
      : path.basename(pdfUri.fsPath);
    const documentUri = vscode.window.activeTextEditor?.document.uri ?? pdfUri;
    return {
      pdfUri,
      pdfKey: pdfUri.toString(),
      pdfRelativePath: relativePath,
      documentUri,
      documentLabel: describeVariant(documentUri, ensured.bundleDir, ensured.manifest),
      manifest: ensured.manifest,
      bundleDir: ensured.bundleDir,
    };
  } catch {
    return fromEditor;
  }
}

export async function resolvePaperForDocumentUri(docUri: vscode.Uri): Promise<ActivePaperContext | undefined> {
  const pdfUri = await findPdfForDocument(docUri);
  if (!pdfUri) {
    return undefined;
  }
  const ensured = await ensureManifest(pdfUri);
  if (!ensured) {
    return undefined;
  }
  const folder = getWorkspaceFolderFor(pdfUri);
  const relativePath = folder
    ? posixRelative(folder.uri, pdfUri)
    : path.basename(pdfUri.fsPath);

  return {
    pdfUri,
    pdfKey: pdfUri.toString(),
    pdfRelativePath: relativePath,
    documentUri: docUri,
    documentLabel: describeVariant(docUri, ensured.bundleDir, ensured.manifest),
    manifest: ensured.manifest,
    bundleDir: ensured.bundleDir,
  };
}

async function resolveFromTabFallback(): Promise<ActivePaperContext | undefined> {
  const tab = vscode.window.tabGroups.activeTabGroup.activeTab;
  const input = tab?.input;
  if (input instanceof vscode.TabInputText) {
    return resolvePaperForDocumentUri(input.uri);
  }
  if (input instanceof vscode.TabInputCustom) {
    return resolvePaperForDocumentUri(input.uri);
  }
  for (const group of vscode.window.tabGroups.all) {
    for (const t of group.tabs) {
      const uri = tabUri(t);
      if (uri) {
        const ctx = await resolvePaperForDocumentUri(uri);
        if (ctx) {
          return ctx;
        }
      }
    }
  }
  return undefined;
}

function tabUri(tab: vscode.Tab): vscode.Uri | undefined {
  const input = tab.input;
  if (input instanceof vscode.TabInputText) {
    return input.uri;
  }
  if (input instanceof vscode.TabInputCustom) {
    return input.uri;
  }
  return undefined;
}

function describeVariant(
  docUri: vscode.Uri,
  bundleDir: vscode.Uri,
  manifest: PaperManifest,
): string {
  if (docUri.fsPath.toLowerCase().endsWith(".pdf")) {
    return "PDF";
  }
  if (docUri.toString() === getExtractUri(bundleDir, manifest).toString()) {
    return "Extracted Markdown";
  }
  const name = path.basename(docUri.fsPath);
  const translation = Object.entries(manifest.translations ?? {}).find(([, file]) => file === name);
  if (translation) {
    return `Translation (${translation[0]})`;
  }
  if (name.endsWith(".md")) {
    return "Markdown";
  }
  return path.basename(docUri.fsPath);
}

function posixRelative(folderUri: vscode.Uri, fileUri: vscode.Uri): string {
  const base = folderUri.fsPath.replace(/\\/g, "/");
  const full = fileUri.fsPath.replace(/\\/g, "/");
  if (full.startsWith(base)) {
    return full.slice(base.length).replace(/^\//, "");
  }
  return path.basename(fileUri.fsPath);
}
