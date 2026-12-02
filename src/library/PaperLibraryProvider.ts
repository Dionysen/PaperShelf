import * as vscode from "vscode";
import { getLibraryUri } from "../config";
import { PaperItem } from "./PaperItem";

export class PaperLibraryProvider implements vscode.TreeDataProvider<PaperItem> {
  private readonly _onDidChangeTreeData = new vscode.EventEmitter<PaperItem | undefined | void>();
  readonly onDidChangeTreeData = this._onDidChangeTreeData.event;

  refresh(): void {
    this._onDidChangeTreeData.fire();
  }

  getTreeItem(element: PaperItem): vscode.TreeItem {
    return element;
  }

  async getChildren(element?: PaperItem): Promise<PaperItem[]> {
    if (element) {
      return [];
    }

    const libraryUri = getLibraryUri();
    if (!libraryUri) {
      return [];
    }

    try {
      const entries = await vscode.workspace.fs.readDirectory(libraryUri);
      return entries
        .filter(([name, type]) => type === vscode.FileType.File && name.toLowerCase().endsWith(".pdf"))
        .sort(([a], [b]) => a.localeCompare(b, undefined, { sensitivity: "base" }))
        .map(([name]) => new PaperItem(vscode.Uri.joinPath(libraryUri, name)));
    } catch {
      return [];
    }
  }
}
