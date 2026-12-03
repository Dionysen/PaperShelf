import * as path from "path";
import * as vscode from "vscode";
import { getConfig } from "../config";
import {
  type PaperManifest,
  pdfRelativePath,
  relocateBundleForPdfRename,
} from "./bundle";
import {
  patchMarkdownSourceField,
  resolveUniquePdfUri,
  stemsEquivalent,
  titleToPdfBasename,
} from "./filenameFromTitle";
import { migrateLastVariant } from "./lastVariant";
import { paperStemForTitle, syncBundleMarkdownFilenames } from "./renameBundleMarkdown";

export interface RenamePdfResult {
  pdfUri: vscode.Uri;
  bundleDir: vscode.Uri;
  manifest: PaperManifest;
  markdown: string;
  renamed: boolean;
  previousName?: string;
}

export async function maybeRenamePdfAfterExtract(options: {
  pdfUri: vscode.Uri;
  bundleDir: vscode.Uri;
  manifest: PaperManifest;
  markdown: string;
  title: string;
}): Promise<RenamePdfResult & { paperStem: string }> {
  const { extractRenamePdfToTitle, extractMaxPdfBasenameLength } = getConfig(options.pdfUri);
  const paperStem = paperStemForTitle(options.title, extractMaxPdfBasenameLength, options.pdfUri);
  if (!extractRenamePdfToTitle) {
    await syncBundleMarkdownFilenames(options.bundleDir, options.manifest, paperStem);
    return {
      pdfUri: options.pdfUri,
      bundleDir: options.bundleDir,
      manifest: options.manifest,
      markdown: options.markdown,
      renamed: false,
      paperStem,
    };
  }

  const title = options.title.trim();
  if (!title) {
    await syncBundleMarkdownFilenames(options.bundleDir, options.manifest, paperStem);
    return {
      pdfUri: options.pdfUri,
      bundleDir: options.bundleDir,
      manifest: options.manifest,
      markdown: options.markdown,
      renamed: false,
      paperStem,
    };
  }

  const currentStem = path.basename(options.pdfUri.fsPath, path.extname(options.pdfUri.fsPath));
  const nextStem = titleToPdfBasename(title, extractMaxPdfBasenameLength);
  if (stemsEquivalent(currentStem, nextStem)) {
    await syncBundleMarkdownFilenames(options.bundleDir, options.manifest, paperStem);
    return {
      pdfUri: options.pdfUri,
      bundleDir: options.bundleDir,
      manifest: options.manifest,
      markdown: options.markdown,
      renamed: false,
      paperStem,
    };
  }

  const parent = vscode.Uri.joinPath(options.pdfUri, "..");
  const targetUri = await resolveUniquePdfUri(parent, nextStem, options.pdfUri);
  if (targetUri.toString() === options.pdfUri.toString()) {
    await syncBundleMarkdownFilenames(options.bundleDir, options.manifest, paperStem);
    return {
      pdfUri: options.pdfUri,
      bundleDir: options.bundleDir,
      manifest: options.manifest,
      markdown: options.markdown,
      renamed: false,
      paperStem,
    };
  }

  await vscode.workspace.fs.rename(options.pdfUri, targetUri, { overwrite: false });
  await migrateLastVariant(options.pdfUri, targetUri);

  const nextManifest = { ...options.manifest };
  const relocated = await relocateBundleForPdfRename(options.pdfUri, targetUri, nextManifest);

  const newRel = pdfRelativePath(targetUri);
  const markdown = newRel
    ? patchMarkdownSourceField(options.markdown, newRel)
    : options.markdown;

  relocated.manifest.title = title;
  const stem = titleToPdfBasename(title, extractMaxPdfBasenameLength);
  await syncBundleMarkdownFilenames(relocated.bundleDir, relocated.manifest, stem);

  return {
    pdfUri: targetUri,
    bundleDir: relocated.bundleDir,
    manifest: relocated.manifest,
    markdown,
    renamed: true,
    previousName: path.basename(options.pdfUri.fsPath),
    paperStem: stem,
  };
}
