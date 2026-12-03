import * as path from "path";
import * as vscode from "vscode";
import { getMetadataUri } from "../config";
import { PaperItem } from "../library/PaperItem";
import {
  findPdfForDocument,
  findExtractUriForPdf,
  getBundleDirForPdf,
  getTranslationFileName,
  getTranslationUri,
  readManifest,
  writeManifest,
} from "../paper/bundle";
import { setLastVariant } from "../paper/lastVariant";
import { chunkMarkdownBody, splitFrontmatter } from "../translate/chunkMarkdown";
import { translateMarkdownChunk } from "../translate/openaiCompatible";
import { getTranslateSettings } from "../translate/settings";

/**
 * Translate extracted markdown for a library paper (PDF tree item).
 */
export async function translatePaper(item?: PaperItem | vscode.Uri): Promise<void> {
  const pdfUri = await resolvePdfUriFromPaper(item);
  if (!pdfUri) {
    return;
  }
  const sourceUri = await resolveExtractUriForPdf(pdfUri);
  if (!sourceUri) {
    void vscode.window.showWarningMessage(
      "PaperShelf: no extracted markdown for this paper — run Extract first.",
    );
    return;
  }
  await translateMarkdown(sourceUri);
}

/**
 * Translate an extracted PaperShelf markdown note into another markdown file.
 */
export async function translateMarkdown(uri?: vscode.Uri): Promise<void> {
  const sourceUri = await resolveMarkdownUri(uri);
  if (!sourceUri) {
    return;
  }

  const settings = await getTranslateSettings();
  if (!settings) {
    return;
  }

  const raw = Buffer.from(await vscode.workspace.fs.readFile(sourceUri)).toString("utf8");
  if (raw.trim().length === 0) {
    void vscode.window.showWarningMessage("PaperShelf: markdown is empty.");
    return;
  }

  const { frontmatter, body } = splitFrontmatter(raw);
  const chunks = chunkMarkdownBody(body, settings.chunkChars);
  if (chunks.length === 0) {
    void vscode.window.showWarningMessage("PaperShelf: nothing to translate in markdown body.");
    return;
  }

  const output = await resolveTranslationOutput(sourceUri, settings.fileSuffix);
  if (!output) {
    void vscode.window.showWarningMessage("PaperShelf: could not resolve translation output path.");
    return;
  }
  const { outUri, pdfUri, bundleDir, manifest, fileName, suffixKey } = output;
  const controller = new AbortController();

  await vscode.window.withProgress(
    {
      location: vscode.ProgressLocation.Notification,
      title: `PaperShelf: translating ${path.basename(sourceUri.fsPath)}…`,
      cancellable: true,
    },
    async (progress, token) => {
      token.onCancellationRequested(() => controller.abort());

      try {
        const translatedChunks: string[] = [];
        for (let i = 0; i < chunks.length; i += 1) {
          if (token.isCancellationRequested) {
            return;
          }

          progress.report({
            message: `chunk ${i + 1}/${chunks.length}`,
            increment: i === 0 ? 0 : 100 / chunks.length,
          });

          const translated = await translateMarkdownChunk(chunks[i], settings, controller.signal);
          translatedChunks.push(translated);
        }

        const nextFrontmatter = updateFrontmatter(frontmatter, {
          translatedFrom: vscode.workspace.asRelativePath(sourceUri),
          translatedAt: new Date().toISOString(),
          targetLanguage: settings.targetLanguage,
          model: settings.model,
        });

        const markdownBody = [
          "---",
          nextFrontmatter,
          "---",
          "",
          translatedChunks.join("\n\n"),
          "",
        ].join("\n");

        await vscode.workspace.fs.writeFile(outUri, Buffer.from(markdownBody, "utf8"));

        if (pdfUri && bundleDir && manifest) {
          manifest.translations = { ...(manifest.translations ?? {}), [suffixKey]: fileName };
          await writeManifest(bundleDir, manifest);
          await setLastVariant(pdfUri, suffixKey);
        }

        const doc = await vscode.workspace.openTextDocument(outUri);
        await vscode.window.showTextDocument(doc, { preview: false });

        void vscode.window.showInformationMessage(
          `PaperShelf: translated ${chunks.length} chunk(s) → ${vscode.workspace.asRelativePath(outUri)}`,
        );
      } catch (error) {
        if (controller.signal.aborted || token.isCancellationRequested) {
          void vscode.window.showWarningMessage("PaperShelf: translation cancelled.");
          return;
        }
        const message = error instanceof Error ? error.message : String(error);
        void vscode.window.showErrorMessage(`PaperShelf: translate failed — ${message}`);
      }
    },
  );
}

async function resolvePdfUriFromPaper(
  item?: PaperItem | vscode.Uri,
): Promise<vscode.Uri | undefined> {
  if (item instanceof PaperItem) {
    return item.uri;
  }
  if (item?.fsPath.toLowerCase().endsWith(".pdf")) {
    return item;
  }
  const active = vscode.window.activeTextEditor?.document.uri;
  if (active?.fsPath.toLowerCase().endsWith(".pdf")) {
    return active;
  }
  return undefined;
}

async function resolveExtractUriForPdf(pdfUri: vscode.Uri): Promise<vscode.Uri | undefined> {
  return findExtractUriForPdf(pdfUri);
}

async function resolveMarkdownUri(uri?: vscode.Uri): Promise<vscode.Uri | undefined> {
  if (uri?.fsPath.toLowerCase().endsWith(".md")) {
    return uri;
  }

  const active = vscode.window.activeTextEditor?.document.uri;
  if (active?.fsPath.toLowerCase().endsWith(".md")) {
    return active;
  }

  if (active?.fsPath.toLowerCase().endsWith(".pdf")) {
    const extractUri = await findExtractUriForPdf(active);
    if (extractUri) {
      return extractUri;
    }
  }

  const metadataUri = getMetadataUri();
  const picked = await vscode.window.showOpenDialog({
    canSelectMany: false,
    defaultUri: metadataUri,
    filters: { Markdown: ["md"] },
    openLabel: "Select markdown to translate",
  });
  return picked?.[0];
}

async function resolveTranslationOutput(
  sourceUri: vscode.Uri,
  suffix: string,
): Promise<
  | {
      outUri: vscode.Uri;
      pdfUri?: vscode.Uri;
      bundleDir?: vscode.Uri;
      manifest?: Awaited<ReturnType<typeof readManifest>>;
      fileName: string;
      suffixKey: string;
    }
  | undefined
> {
  const suffixKey = suffix.replace(/^\./, "");

  const pdfUri = await findPdfForDocument(sourceUri);
  const bundleDir = pdfUri ? await getBundleDirForPdf(pdfUri) : undefined;
  if (bundleDir && sourceUri.fsPath.startsWith(bundleDir.fsPath)) {
    const manifest = await readManifest(bundleDir);
    if (!manifest) {
      return undefined;
    }
    const fileName = getTranslationFileName(suffixKey, manifest);
    return {
      outUri: getTranslationUri(bundleDir, suffixKey, manifest),
      pdfUri,
      bundleDir,
      manifest,
      fileName,
      suffixKey,
    };
  }

  const legacyOut = buildLegacyOutputUri(sourceUri, suffixKey);
  return {
    outUri: legacyOut,
    fileName: path.basename(legacyOut.fsPath),
    suffixKey,
  };
}

function buildLegacyOutputUri(sourceUri: vscode.Uri, suffixKey: string): vscode.Uri {
  const ext = path.extname(sourceUri.fsPath);
  const base = path.basename(sourceUri.fsPath, ext);
  const fileName = base.endsWith(`.${suffixKey}`) ? `${base}${ext}` : `${base}.${suffixKey}${ext}`;
  return vscode.Uri.joinPath(sourceUri, "..", fileName);
}

function updateFrontmatter(
  frontmatter: string | undefined,
  fields: Record<string, string>,
): string {
  const lines = (frontmatter ?? "")
    .split(/\r?\n/)
    .map((line) => line.trimEnd())
    .filter((line) => line.length > 0)
    .filter((line) => !/^(translatedFrom|translatedAt|targetLanguage|model)\s*:/.test(line));

  for (const [key, value] of Object.entries(fields)) {
    lines.push(`${key}: ${JSON.stringify(value)}`);
  }
  return lines.join("\n");
}
