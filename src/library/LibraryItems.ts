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

export const UNCATEGORIZED_KEY = "__uncategorized__";

export class CategoryItem extends vscode.TreeItem {
  constructor(
    public readonly folder: vscode.WorkspaceFolder,
    /** Display label; `UNCATEGORIZED_KEY` for uncategorized bucket. */
    public readonly categoryKey: string,
    public readonly categoryLabel: string,
    count?: number,
  ) {
    super(categoryLabel, vscode.TreeItemCollapsibleState.Collapsed);
    this.contextValue = categoryKey === UNCATEGORIZED_KEY ? "categoryUncategorized" : "category";
    this.iconPath = new vscode.ThemeIcon("tag");
    this.description = typeof count === "number" ? `${count}` : undefined;
    this.tooltip = categoryKey === UNCATEGORIZED_KEY ? "Papers without a category" : categoryLabel;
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
