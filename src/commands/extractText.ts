import * as path from "path";
import * as vscode from "vscode";
import { PaperItem } from "../library/PaperItem";
import {
  ASSETS_DIR,
  ensureManifest,
  getAssetsUri,
  getExtractUri,
  parseTitleFromMarkdown,
  writeManifest,
} from "../paper/bundle";
import { applyExtractToManifest } from "../metadata/inferFromExtract";
import { maybeRenamePdfAfterExtract } from "../paper/renamePdfByTitle";
import { setLastVariant } from "../paper/lastVariant";
import { extractPdfText, formatExtractedMarkdown } from "../pdf/extractPdfText";

/**
 * Extract the PDF in the active editor/tab.
 */
export async function extractActivePaper(): Promise<void> {
  const uri = getActivePdfUri();
  if (!uri) {
    void vscode.window.showWarningMessage("PaperShelf: no active PDF to extract.");
    return;
  }
  await runExtract(uri);
}

/**
 * Extract a chosen PDF: context item/uri if provided, otherwise file picker.
 */
export async function extractPaper(item?: PaperItem | vscode.Uri): Promise<void> {
  const uri = await resolvePickedPdfUri(item);
  if (!uri) {
    return;
  }
  await runExtract(uri);
}

async function runExtract(uri: vscode.Uri): Promise<void> {
  const bundle = await ensureManifest(uri);
  if (!bundle) {
    void vscode.window.showWarningMessage("PaperShelf: PDF must belong to an open workspace folder.");
    return;
  }

  let pdfUri = uri;
  let { bundleDir, manifest } = bundle;

  await vscode.window.withProgress(
    {
      location: vscode.ProgressLocation.Notification,
      title: `PaperShelf: extracting ${path.basename(uri.fsPath)}…`,
    },
    async () => {
      try {
        const assetsUri = getAssetsUri(bundleDir);
        await vscode.workspace.fs.createDirectory(bundleDir);
        await vscode.workspace.fs.createDirectory(assetsUri);

        const bytes = await vscode.workspace.fs.readFile(pdfUri);
        const extracted = await extractPdfText(bytes);

        for (const figure of extracted.figures) {
          await vscode.workspace.fs.writeFile(
            vscode.Uri.joinPath(assetsUri, figure.fileName),
            figure.data,
          );
        }

        const markdown = formatExtractedMarkdown({
          source: vscode.workspace.asRelativePath(pdfUri),
          extractedAt: new Date().toISOString(),
          pages: extracted.pages,
          total: extracted.total,
          info: extracted.info,
          figures: extracted.figures.map((figure) => ({
            page: figure.page,
            index: figure.index,
            source: figure.source,
            width: figure.width,
            height: figure.height,
            relPath: `${ASSETS_DIR}/${figure.fileName}`,
          })),
        });

        const title =
          parseTitleFromMarkdown(markdown) || extracted.info.title?.trim() || manifest.displayName;

        const renamed = await maybeRenamePdfAfterExtract({
          pdfUri,
          bundleDir,
          manifest,
          markdown,
          title,
        });
        pdfUri = renamed.pdfUri;
        bundleDir = renamed.bundleDir;
        manifest = renamed.manifest;

        const outUri = getExtractUri(bundleDir, manifest);

        await vscode.workspace.fs.writeFile(outUri, Buffer.from(renamed.markdown, "utf8"));
        manifest.assetsDir = ASSETS_DIR;
        manifest.extractedAt = new Date().toISOString();
        const joinedText = extracted.pages
          .slice(0, 3)
          .map((p) => p.text)
          .join("\n");
        applyExtractToManifest(manifest, {
          title,
          info: extracted.info,
          pdfInfo: extracted.pdfInfo,
          joinedText,
          markdown: renamed.markdown,
        });
        await writeManifest(bundleDir, manifest);

        const doc = await vscode.workspace.openTextDocument(outUri);
        await vscode.window.showTextDocument(doc, { preview: false, viewColumn: vscode.ViewColumn.One });
        await setLastVariant(pdfUri, "extract");
        await vscode.commands.executeCommand("papershelf.refreshLibrary");
        await vscode.commands.executeCommand("papershelf.openMetadataPanel");

        const hasText = extracted.pages.some((page) => page.text.trim().length > 0);
        if (!hasText && extracted.figures.length === 0) {
          void vscode.window.showWarningMessage(
            "PaperShelf: no extractable text or figures found.",
          );
          return;
        }

        const embedded = extracted.figures.filter((figure) => figure.source === "embedded").length;
        const screenshots = extracted.figures.filter((figure) => figure.source === "screenshot").length;
        const renameNote = renamed.renamed
          ? ` Renamed PDF: ${renamed.previousName} → ${path.basename(pdfUri.fsPath)}.`
          : "";
        void vscode.window.showInformationMessage(
          `PaperShelf: extracted ${extracted.total} page(s), ${embedded} image(s), ${screenshots} screenshot(s) → ${vscode.workspace.asRelativePath(outUri)}.${renameNote}`,
        );
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        void vscode.window.showErrorMessage(`PaperShelf: extract failed — ${message}`);
      }
    },
  );
}

function getActivePdfUri(): vscode.Uri | undefined {
  const tab = vscode.window.tabGroups.activeTabGroup.activeTab;
  const input = tab?.input;
  if (
    (input instanceof vscode.TabInputCustom || input instanceof vscode.TabInputText) &&
    input.uri.fsPath.toLowerCase().endsWith(".pdf")
  ) {
    return input.uri;
  }

  const active = vscode.window.activeTextEditor?.document.uri;
  if (active?.fsPath.toLowerCase().endsWith(".pdf")) {
    return active;
  }

  return undefined;
}

async function resolvePickedPdfUri(
  item?: PaperItem | vscode.Uri,
): Promise<vscode.Uri | undefined> {
  if (item instanceof PaperItem) {
    return item.uri;
  }
  if (item instanceof vscode.Uri) {
    return item;
  }

  const picked = await vscode.window.showOpenDialog({
    canSelectMany: false,
    filters: { PDF: ["pdf"] },
    openLabel: "Select paper to extract",
  });
  return picked?.[0];
}
