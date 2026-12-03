import * as path from "path";
import * as vscode from "vscode";

export class PaperItem extends vscode.TreeItem {
  constructor(public readonly uri: vscode.Uri, badge?: string, title?: string) {
    const fileName = path.basename(uri.fsPath);
    const label = title?.trim() || fileName;
    super(label, vscode.TreeItemCollapsibleState.None);
    this.resourceUri = uri;
    this.contextValue = "paper";
    this.tooltip = title?.trim() ? `${title.trim()}\n${uri.fsPath}` : uri.fsPath;

    const descParts: string[] = [];
    if (title?.trim() && title.trim() !== fileName) {
      descParts.push(fileName);
    }
    if (badge) {
      descParts.push(badge);
    }
    if (descParts.length > 0) {
      this.description = descParts.join(" · ");
    }
    this.command = {
      command: "papershelf.openPaper",
      title: "Open Paper",
      arguments: [this],
    };
    this.iconPath = new vscode.ThemeIcon("file-pdf");
  }
}
