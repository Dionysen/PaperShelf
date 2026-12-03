import * as path from "path";
import * as vscode from "vscode";
import { getLibraryExcludeGlob } from "../config";

export interface IndexedPdf {
  uri: vscode.Uri;
  /** Posix path relative to the workspace folder root. */
  relativePath: string;
}

const RESCAN_DEBOUNCE_MS = 600;

export class PdfIndex implements vscode.Disposable {
  private readonly cache = new Map<string, IndexedPdf[]>();
  private readonly scanPromises = new Map<string, Promise<void>>();
  private readonly rescanTimers = new Map<string, ReturnType<typeof setTimeout>>();
  private readonly folderDisposables = new Map<string, vscode.Disposable[]>();
  private readonly disposables: vscode.Disposable[] = [];

  private readonly _onDidChange = new vscode.EventEmitter<void>();
  readonly onDidChange = this._onDidChange.event;

  constructor() {
    for (const folder of vscode.workspace.workspaceFolders ?? []) {
      this.attachFolder(folder);
    }

    this.disposables.push(
      vscode.workspace.onDidChangeWorkspaceFolders((e) => {
        for (const folder of e.removed) {
          this.detachFolder(folder);
        }
        for (const folder of e.added) {
          this.attachFolder(folder);
        }
        this._onDidChange.fire();
      }),
      vscode.workspace.onDidRenameFiles((e) => {
        let touched = false;
        for (const { oldUri, newUri } of e.files) {
          if (this.isPdfUri(oldUri) || this.isPdfUri(newUri)) {
            touched = true;
            const folder = vscode.workspace.getWorkspaceFolder(newUri) ?? vscode.workspace.getWorkspaceFolder(oldUri);
            if (folder) {
              this.scheduleRescan(folder);
            }
          }
        }
        if (touched) {
          this._onDidChange.fire();
        }
      }),
      this._onDidChange,
    );
  }

  dispose(): void {
    for (const timer of this.rescanTimers.values()) {
      clearTimeout(timer);
    }
    this.rescanTimers.clear();
    vscode.Disposable.from(...this.disposables).dispose();
  }

  async ensureScanned(folder: vscode.WorkspaceFolder): Promise<void> {
    const key = folder.uri.toString();
    if (this.cache.has(key)) {
      return;
    }
    let pending = this.scanPromises.get(key);
    if (!pending) {
      pending = this.scanFolder(folder);
      this.scanPromises.set(key, pending);
      void pending.finally(() => this.scanPromises.delete(key));
    }
    await pending;
  }

  async rescanAll(): Promise<void> {
    const folders = vscode.workspace.workspaceFolders ?? [];
    await Promise.all(folders.map((folder) => this.scanFolder(folder)));
    this._onDidChange.fire();
  }

  getPdfs(folder: vscode.WorkspaceFolder): IndexedPdf[] {
    return this.cache.get(folder.uri.toString()) ?? [];
  }

  private attachFolder(folder: vscode.WorkspaceFolder): void {
    const key = folder.uri.toString();
    if (this.folderDisposables.has(key)) {
      return;
    }

    const pattern = new vscode.RelativePattern(folder, "**/*");
    const watcher = vscode.workspace.createFileSystemWatcher(pattern);

    const bump = (uri: vscode.Uri): void => {
      if (!this.isUnderFolder(uri, folder)) {
        return;
      }
      if (this.isPdfUri(uri)) {
        this._onDidChange.fire();
      }
      this.scheduleRescan(folder);
    };

    const local: vscode.Disposable[] = [
      watcher,
      watcher.onDidCreate(bump),
      watcher.onDidChange(bump),
      watcher.onDidDelete(bump),
    ];
    this.folderDisposables.set(key, local);

    void this.scanFolder(folder);
  }

  private detachFolder(folder: vscode.WorkspaceFolder): void {
    const key = folder.uri.toString();
    this.cache.delete(key);
    const timer = this.rescanTimers.get(key);
    if (timer) {
      clearTimeout(timer);
      this.rescanTimers.delete(key);
    }
    const local = this.folderDisposables.get(key);
    if (local) {
      vscode.Disposable.from(...local).dispose();
      this.folderDisposables.delete(key);
    }
  }

  private scheduleRescan(folder: vscode.WorkspaceFolder): void {
    const key = folder.uri.toString();
    const existing = this.rescanTimers.get(key);
    if (existing) {
      clearTimeout(existing);
    }
    this.rescanTimers.set(
      key,
      setTimeout(() => {
        this.rescanTimers.delete(key);
        void this.scanFolder(folder).then(() => this._onDidChange.fire());
      }, RESCAN_DEBOUNCE_MS),
    );
  }

  private async scanFolder(folder: vscode.WorkspaceFolder): Promise<void> {
    const exclude = getLibraryExcludeGlob(folder.uri);
    const pattern = new vscode.RelativePattern(folder, "**/*.pdf");
    const uris = await vscode.workspace.findFiles(pattern, exclude);

    const pdfs: IndexedPdf[] = uris
      .map((uri) => ({
        uri,
        relativePath: toPosixRelative(folder.uri, uri),
      }))
      .sort((a, b) => a.relativePath.localeCompare(b.relativePath, undefined, { sensitivity: "base" }));

    this.cache.set(folder.uri.toString(), pdfs);
  }

  private isPdfUri(uri: vscode.Uri): boolean {
    return uri.fsPath.toLowerCase().endsWith(".pdf");
  }

  private isUnderFolder(uri: vscode.Uri, folder: vscode.WorkspaceFolder): boolean {
    const root = folder.uri.fsPath;
    const target = uri.fsPath;
    if (process.platform === "win32") {
      return target.toLowerCase().startsWith(root.toLowerCase() + path.sep) || target.toLowerCase() === root.toLowerCase();
    }
    return target.startsWith(root + path.sep) || target === root;
  }
}

function toPosixRelative(root: vscode.Uri, file: vscode.Uri): string {
  return path.relative(root.fsPath, file.fsPath).split(path.sep).join("/");
}
