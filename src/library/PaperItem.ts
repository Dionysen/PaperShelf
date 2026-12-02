import * as path from "path";
import * as vscode from "vscode";

export class PaperItem extends vscode.TreeItem {
  constructor(public readonly uri: vscode.Uri) {
    const name = path.basename(uri.fsPath);
    super(name, vscode.TreeItemCollapsibleState.None);
    this.resourceUri = uri;
    this.contextValue = "paper";
    this.tooltip = uri.fsPath;
    this.command = {
      command: "papershelf.openPaper",
      title: "Open Paper",
      arguments: [this],
    };
    this.iconPath = new vscode.ThemeIcon("file-pdf");
  }
}
