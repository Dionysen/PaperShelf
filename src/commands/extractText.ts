import * as path from "path";
import * as vscode from "vscode";
import { getMetadataUri } from "../config";
import { PaperItem } from "../library/PaperItem";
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
  const metadataUri = getMetadataUri();
  if (!metadataUri) {
    void vscode.window.showWarningMessage("PaperShelf: open a workspace folder first.");
    return;
  }

  const stem = path.basename(uri.fsPath, path.extname(uri.fsPath));
  const outUri = vscode.Uri.joinPath(metadataUri, `${stem}.md`);

  await vscode.window.withProgress(
    {
      location: vscode.ProgressLocation.Notification,
      title: `PaperShelf: extracting ${path.basename(uri.fsPath)}…`,
    },
    async () => {
      try {
        await vscode.workspace.fs.createDirectory(metadataUri);

        const bytes = await vscode.workspace.fs.readFile(uri);
        const extracted = await extractPdfText(bytes);
        const markdown = formatExtractedMarkdown({
          source: vscode.workspace.asRelativePath(uri),
          extractedAt: new Date().toISOString(),
          pages: extracted.pages,
          total: extracted.total,
          info: extracted.info,
        });

        await vscode.workspace.fs.writeFile(outUri, Buffer.from(markdown, "utf8"));

        const doc = await vscode.workspace.openTextDocument(outUri);
        await vscode.window.showTextDocument(doc, { preview: false });

        const hasText = extracted.pages.some((page) => page.text.trim().length > 0);
        if (!hasText) {
          void vscode.window.showWarningMessage(
            "PaperShelf: no extractable text found (scanned/image PDF?).",
          );
          return;
        }

        void vscode.window.showInformationMessage(
          `PaperShelf: extracted ${extracted.total} page(s) → ${vscode.workspace.asRelativePath(outUri)}`,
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
