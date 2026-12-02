import * as path from "path";
import * as vscode from "vscode";
import { getConfig } from "../config";
import { PaperItem } from "../library/PaperItem";

/**
 * Stub: later extract DOI/title/author and rename with papershelf.renamePattern.
 */
export async function renameFromMetadata(item?: PaperItem | vscode.Uri): Promise<void> {
  const uri = await resolvePdfUri(item);
  if (!uri) {
    return;
  }

  const pattern = getConfig().renamePattern;
  const base = path.basename(uri.fsPath, path.extname(uri.fsPath));
  void vscode.window.showInformationMessage(
    `PaperShelf: rename stub for "${base}" (pattern: ${pattern}). Metadata extraction comes next.`,
  );
}

async function resolvePdfUri(item?: PaperItem | vscode.Uri): Promise<vscode.Uri | undefined> {
  if (item instanceof PaperItem) {
    return item.uri;
  }
  if (item instanceof vscode.Uri) {
    return item;
  }

  const active = vscode.window.activeTextEditor?.document.uri;
  if (active?.fsPath.toLowerCase().endsWith(".pdf")) {
    return active;
  }

  const picked = await vscode.window.showOpenDialog({
    canSelectMany: false,
    filters: { PDF: ["pdf"] },
    openLabel: "Select paper to rename",
  });
  return picked?.[0];
}
