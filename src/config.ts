import * as path from "path";
import * as vscode from "vscode";

export interface PaperShelfConfig {
  libraryPath: string;
  metadataDir: string;
  renamePattern: string;
}

export function getConfig(): PaperShelfConfig {
  const config = vscode.workspace.getConfiguration("papershelf");
  return {
    libraryPath: config.get<string>("libraryPath", "papers"),
    metadataDir: config.get<string>("metadataDir", "papers/.lit"),
    renamePattern: config.get<string>("renamePattern", "{author}{year}_{title}"),
  };
}

export function getWorkspaceRoot(): vscode.Uri | undefined {
  return vscode.workspace.workspaceFolders?.[0]?.uri;
}

export function resolveWorkspacePath(relativePath: string): vscode.Uri | undefined {
  const root = getWorkspaceRoot();
  if (!root) {
    return undefined;
  }
  return vscode.Uri.joinPath(root, ...relativePath.split(/[/\\]+/).filter(Boolean));
}

export function getLibraryUri(): vscode.Uri | undefined {
  return resolveWorkspacePath(getConfig().libraryPath);
}

export function getMetadataUri(): vscode.Uri | undefined {
  return resolveWorkspacePath(getConfig().metadataDir);
}

export function toPosixRelative(from: vscode.Uri, file: vscode.Uri): string {
  return path.relative(from.fsPath, file.fsPath).split(path.sep).join("/");
}
