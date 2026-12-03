import * as vscode from "vscode";
import {
  formatBundleDescription,
  legacyExtractUri,
  MANIFEST_FILE,
  readManifest,
  readTitleFromMarkdownFile,
  resolvePdfUri,
  summarizeBundle,
  type BundleSummary,
} from "./bundle";
import { getMetadataUriFor, getWorkspaceFolderFor } from "../config";

export class BundleIndex implements vscode.Disposable {
  private readonly cache = new Map<string, BundleSummary>();
  private readonly legacyTitleCache = new Map<string, string>();
  private readonly disposables: vscode.Disposable[] = [];

  private readonly _onDidChange = new vscode.EventEmitter<void>();
  readonly onDidChange = this._onDidChange.event;

  constructor() {
    for (const folder of vscode.workspace.workspaceFolders ?? []) {
      void this.refreshWorkspaceFolder(folder);
      this.attachWatchers(folder);
    }

    this.disposables.push(
      vscode.workspace.onDidChangeWorkspaceFolders((e) => {
        for (const folder of e.removed) {
          this.purgeFolder(folder);
        }
        for (const folder of e.added) {
          void this.refreshWorkspaceFolder(folder);
          this.attachWatchers(folder);
        }
        this._onDidChange.fire();
      }),
      this._onDidChange,
    );
  }

  dispose(): void {
    vscode.Disposable.from(...this.disposables).dispose();
  }

  getSummary(pdfUri: vscode.Uri): BundleSummary | undefined {
    return this.cache.get(pdfUri.toString());
  }

  getAllCategories(): string[] {
    const set = new Set<string>();
    for (const summary of this.cache.values()) {
      const cat = summary.category?.trim();
      if (cat) {
        set.add(cat);
      }
    }
    return [...set].sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base" }));
  }

  getAllTags(): string[] {
    const set = new Set<string>();
    for (const summary of this.cache.values()) {
      for (const tag of summary.tags ?? []) {
        set.add(tag);
      }
    }
    return [...set].sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base" }));
  }

  getDescription(pdfUri: vscode.Uri): string | undefined {
    return formatBundleDescription(this.getSummary(pdfUri));
  }

  getTitle(pdfUri: vscode.Uri): string | undefined {
    return this.getSummary(pdfUri)?.title?.trim() || this.legacyTitleCache.get(pdfUri.toString());
  }

  async resolveTitle(pdfUri: vscode.Uri): Promise<string | undefined> {
    const known = this.getTitle(pdfUri);
    if (known) {
      return known;
    }
    const legacy = await legacyExtractUri(pdfUri);
    if (!legacy) {
      return undefined;
    }
    const title = await readTitleFromMarkdownFile(legacy);
    if (title) {
      this.legacyTitleCache.set(pdfUri.toString(), title);
    }
    return title;
  }

  async refreshAll(): Promise<void> {
    const folders = vscode.workspace.workspaceFolders ?? [];
    await Promise.all(folders.map((folder) => this.refreshWorkspaceFolder(folder)));
    this._onDidChange.fire();
  }

  private attachWatchers(folder: vscode.WorkspaceFolder): void {
    const metaRoot = getMetadataUriFor(folder.uri);
    if (!metaRoot) {
      return;
    }
    const pattern = new vscode.RelativePattern(metaRoot, "**/*");
    const watcher = vscode.workspace.createFileSystemWatcher(pattern);
    const bump = (): void => {
      void this.refreshWorkspaceFolder(folder).then(() => this._onDidChange.fire());
    };
    this.disposables.push(watcher, watcher.onDidCreate(bump), watcher.onDidChange(bump), watcher.onDidDelete(bump));
  }

  private purgeFolder(folder: vscode.WorkspaceFolder): void {
    for (const key of [...this.cache.keys()]) {
      const pdfUri = vscode.Uri.parse(key);
      const owner = getWorkspaceFolderFor(pdfUri);
      if (owner?.uri.toString() === folder.uri.toString()) {
        this.cache.delete(key);
      }
    }
  }

  private async refreshWorkspaceFolder(folder: vscode.WorkspaceFolder): Promise<void> {
    const metaRoot = getMetadataUriFor(folder.uri);
    if (!metaRoot) {
      return;
    }

    try {
      const entries = await vscode.workspace.fs.readDirectory(metaRoot);
      for (const [name, type] of entries) {
        if (type !== vscode.FileType.Directory) {
          continue;
        }
        const bundleDir = vscode.Uri.joinPath(metaRoot, name);
        const manifestUri = vscode.Uri.joinPath(bundleDir, MANIFEST_FILE);
        let manifest;
        try {
          manifest = await readManifest(bundleDir);
        } catch {
          manifest = undefined;
        }
        if (!manifest?.pdf) {
          try {
            await vscode.workspace.fs.stat(manifestUri);
          } catch {
            continue;
          }
          continue;
        }
        const pdfUri = resolvePdfUri(manifest.pdf, folder);
        const summary = await summarizeBundle(bundleDir);
        this.cache.set(pdfUri.toString(), summary);
      }
    } catch {
      // metadata root may not exist yet
    }
  }
}
