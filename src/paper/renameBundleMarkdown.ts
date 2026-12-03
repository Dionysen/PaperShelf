import * as path from "path";
import * as vscode from "vscode";
import { EXTRACT_FILE, type PaperManifest } from "./bundle";
import {
  extractMarkdownFileName,
  titleToPdfBasename,
  translationMarkdownFileName,
} from "./filenameFromTitle";

/**
 * Rename extract / translation files inside a bundle to match the paper stem.
 * Updates manifest.extract and manifest.translations.
 */
export async function syncBundleMarkdownFilenames(
  bundleDir: vscode.Uri,
  manifest: PaperManifest,
  stem: string,
): Promise<PaperManifest> {
  const nextExtract = extractMarkdownFileName(stem);
  const currentExtract = manifest.extract ?? EXTRACT_FILE;

  if (currentExtract !== nextExtract) {
    const from = vscode.Uri.joinPath(bundleDir, currentExtract);
    const to = vscode.Uri.joinPath(bundleDir, nextExtract);
    try {
      await vscode.workspace.fs.stat(from);
      if (!(await exists(to))) {
        await vscode.workspace.fs.rename(from, to, { overwrite: false });
      }
    } catch {
      // no file yet — caller will write to nextExtract
    }
  }
  manifest.extract = nextExtract;

  if (manifest.translations) {
    const nextTranslations: Record<string, string> = {};
    for (const [suffix, oldName] of Object.entries(manifest.translations)) {
      const newName = translationMarkdownFileName(stem, suffix);
      if (oldName !== newName) {
        const from = vscode.Uri.joinPath(bundleDir, oldName);
        const to = vscode.Uri.joinPath(bundleDir, newName);
        try {
          await vscode.workspace.fs.stat(from);
          if (!(await exists(to))) {
            await vscode.workspace.fs.rename(from, to, { overwrite: false });
          }
        } catch {
          // missing translation file
        }
      }
      nextTranslations[suffix] = newName;
    }
    manifest.translations = nextTranslations;
  }

  return manifest;
}

export function paperStemForTitle(title: string, maxLength: number, pdfUri: vscode.Uri): string {
  if (title.trim()) {
    return titleToPdfBasename(title, maxLength);
  }
  return path.basename(pdfUri.fsPath, path.extname(pdfUri.fsPath));
}

async function exists(uri: vscode.Uri): Promise<boolean> {
  try {
    await vscode.workspace.fs.stat(uri);
    return true;
  } catch {
    return false;
  }
}
