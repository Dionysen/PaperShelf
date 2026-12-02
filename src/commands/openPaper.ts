import * as vscode from "vscode";
import { PaperItem } from "../library/PaperItem";

export async function openPaper(item?: PaperItem | vscode.Uri): Promise<void> {
  const uri = item instanceof PaperItem ? item.uri : item;
  if (!uri) {
    void vscode.window.showWarningMessage("PaperShelf: no paper selected.");
    return;
  }

  await vscode.commands.executeCommand("vscode.open", uri);
}
