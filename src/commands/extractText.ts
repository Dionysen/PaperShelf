import * as path from "path";
import * as vscode from "vscode";
import { getMetadataUri } from "../config";
import { PaperItem } from "../library/PaperItem";

/**
 * Stub: later extract PDF text beside the paper under metadataDir.
 */
export async function extractText(item?: PaperItem | vscode.Uri): Promise<void> {
  const uri = await resolvePdfUri(item);
  if (!uri) {
    return;
  }

  const metadataUri = getMetadataUri();
  const stem = path.basename(uri.fsPath, path.extname(uri.fsPath));
  const targetHint = metadataUri
    ? vscode.Uri.joinPath(metadataUri, `${stem}.md`).fsPath
    : `${stem}.md`;

  void vscode.window.showInformationMessage(
    `PaperShelf: extract stub for "${stem}". Planned output: ${targetHint}`,
  );
}

async function resolvePdfUri(item?: PaperItem | vscode.Uri): Promise<vscode.Uri | undefined> {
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
