import * as vscode from "vscode";
import { getLibraryDisplayMode } from "../config";
import { FolderItem, WorkspaceRootItem } from "./LibraryItems";
import { BundleIndex } from "../paper/BundleIndex";
import { IndexedPdf, PdfIndex } from "./PdfIndex";
import { PaperItem } from "./PaperItem";

export class PaperLibraryProvider implements vscode.TreeDataProvider<vscode.TreeItem> {
  private readonly _onDidChangeTreeData = new vscode.EventEmitter<vscode.TreeItem | undefined | void>();
  readonly onDidChangeTreeData = this._onDidChangeTreeData.event;

  constructor(
    private readonly index: PdfIndex,
    private readonly bundleIndex: BundleIndex,
  ) {
    index.onDidChange(() => this.refresh());
    bundleIndex.onDidChange(() => this.refresh());
  }

  refresh(): void {
    this._onDidChangeTreeData.fire();
  }

  getTreeItem(element: vscode.TreeItem): vscode.TreeItem {
    return element;
  }

  async getChildren(element?: vscode.TreeItem): Promise<vscode.TreeItem[]> {
    const folders = vscode.workspace.workspaceFolders;
    if (!folders?.length) {
      return [];
    }

    if (!element) {
      await Promise.all(folders.map((folder) => this.index.ensureScanned(folder)));
      return folders.map((folder) => new WorkspaceRootItem(folder));
    }

    const mode = getLibraryDisplayMode();

    if (element instanceof WorkspaceRootItem) {
      const pdfs = this.index.getPdfs(element.folder);
      if (mode === "list") {
        return Promise.all(pdfs.map((pdf) => this.makePaperItem(pdf)));
      }
      return this.childrenAt(element.folder, "", pdfs);
    }

    if (element instanceof FolderItem) {
      const pdfs = this.index.getPdfs(element.folder);
      return this.childrenAt(element.folder, element.relativeDir, pdfs);
    }

    return [];
  }

  private async childrenAt(
    folder: vscode.WorkspaceFolder,
    relativeDir: string,
    pdfs: IndexedPdf[],
  ): Promise<vscode.TreeItem[]> {
    const prefix = relativeDir ? `${relativeDir}/` : "";
    const childDirs = new Set<string>();
    const papers: IndexedPdf[] = [];

    for (const pdf of pdfs) {
      if (relativeDir && !pdf.relativePath.startsWith(prefix)) {
        continue;
      }
      const rest = pdf.relativePath.slice(prefix.length);
      const slash = rest.indexOf("/");
      if (slash === -1) {
        papers.push(pdf);
      } else {
        childDirs.add(rest.slice(0, slash));
      }
    }

    const dirs = [...childDirs].sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base" }));
    const dirItems = dirs.map((name) => {
      const childRelative = relativeDir ? `${relativeDir}/${name}` : name;
      return new FolderItem(folder, childRelative);
    });

    const paperItems = await Promise.all(papers.map((pdf) => this.makePaperItem(pdf)));
    return [...dirItems, ...paperItems];
  }

  private async makePaperItem(pdf: IndexedPdf): Promise<PaperItem> {
    const title = await this.bundleIndex.resolveTitle(pdf.uri);
    return new PaperItem(pdf.uri, this.bundleIndex.getDescription(pdf.uri), title);
  }
}
