import * as path from "path";
import * as vscode from "vscode";

export type LibraryDisplayMode = "list" | "tree";
export type LibraryGroupBy = "folder" | "category";
export type LibrarySortKey = "title" | "year" | "author" | "rating" | "added" | "modified";

export interface PaperShelfConfig {
  libraryPath: string;
  metadataDir: string;
  renamePattern: string;
  libraryDisplayMode: LibraryDisplayMode;
  libraryGroupBy: LibraryGroupBy;
  librarySortKey: LibrarySortKey;
  librarySortDirection: "asc" | "desc";
  libraryExclude: string;
  extractRenamePdfToTitle: boolean;
  extractMaxPdfBasenameLength: number;
}

const DEFAULT_LIBRARY_EXCLUDE =
  "**/{node_modules,.git,out,dist,build,.venv,.cache,.lit,vendor}/**";

export function getConfig(scope?: vscode.Uri): PaperShelfConfig {
  const config = vscode.workspace.getConfiguration("papershelf", scope);
  return {
    libraryPath: config.get<string>("libraryPath", "papers"),
    metadataDir: config.get<string>("metadataDir", "papers/.lit"),
    renamePattern: config.get<string>("renamePattern", "{author}{year}_{title}"),
    libraryDisplayMode: config.get<LibraryDisplayMode>("library.displayMode", "tree"),
    libraryGroupBy: config.get<LibraryGroupBy>("library.groupBy", "folder"),
    librarySortKey: config.get<LibrarySortKey>("library.sortKey", "title"),
    librarySortDirection: config.get<"asc" | "desc">("library.sortDirection", "asc"),
    libraryExclude: config.get<string>("library.exclude", DEFAULT_LIBRARY_EXCLUDE),
    extractRenamePdfToTitle: config.get<boolean>("extract.renamePdfToTitle", true),
    extractMaxPdfBasenameLength: config.get<number>("extract.maxPdfBasenameLength", 80),
  };
}

export function getLibraryDisplayMode(): LibraryDisplayMode {
  return getConfig().libraryDisplayMode;
}

export function getLibraryGroupBy(): LibraryGroupBy {
  return getConfig().libraryGroupBy;
}

export function getLibraryExcludeGlob(scope?: vscode.Uri): string {
  return getConfig(scope).libraryExclude;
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

export function getWorkspaceFolderFor(uri: vscode.Uri): vscode.WorkspaceFolder | undefined {
  return vscode.workspace.getWorkspaceFolder(uri);
}

export function getMetadataUri(): vscode.Uri | undefined {
  const root = getWorkspaceRoot();
  if (!root) {
    return undefined;
  }
  return getMetadataUriFor(root);
}

/** Metadata output directory for a file (or folder) inside a workspace root. */
export function getMetadataUriFor(target: vscode.Uri): vscode.Uri | undefined {
  const wsFolder =
    vscode.workspace.getWorkspaceFolder(target) ??
    (vscode.workspace.workspaceFolders?.length === 1 ? vscode.workspace.workspaceFolders[0] : undefined);
  if (!wsFolder) {
    return undefined;
  }
  const { metadataDir } = getConfig(wsFolder.uri);
  return vscode.Uri.joinPath(wsFolder.uri, ...metadataDir.split(/[/\\]+/).filter(Boolean));
}

export function toPosixRelative(from: vscode.Uri, file: vscode.Uri): string {
  return path.relative(from.fsPath, file.fsPath).split(path.sep).join("/");
}
