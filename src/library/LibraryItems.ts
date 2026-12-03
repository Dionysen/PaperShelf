import * as path from "path";
import * as vscode from "vscode";

export class WorkspaceRootItem extends vscode.TreeItem {
  constructor(public readonly folder: vscode.WorkspaceFolder) {
    super(folder.name, vscode.TreeItemCollapsibleState.Expanded);
    this.contextValue = "workspaceRoot";
    this.iconPath = new vscode.ThemeIcon("root-folder");
    this.tooltip = folder.uri.fsPath;
  }
}

export class FolderItem extends vscode.TreeItem {
  constructor(
    public readonly folder: vscode.WorkspaceFolder,
    /** Posix path relative to workspace root, no leading/trailing slash. */
    public readonly relativeDir: string,
  ) {
    const label = path.posix.basename(relativeDir) || relativeDir;
    super(label, vscode.TreeItemCollapsibleState.Collapsed);
    this.contextValue = "folder";
    this.iconPath = new vscode.ThemeIcon("folder");
    this.tooltip = relativeDir;
  }
}
