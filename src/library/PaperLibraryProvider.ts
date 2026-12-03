import * as vscode from "vscode";
import { getConfig, getLibraryDisplayMode, getLibraryGroupBy } from "../config";
import { CategoryItem, FolderItem, UNCATEGORIZED_KEY, WorkspaceRootItem } from "./LibraryItems";
import { sortPapers } from "./librarySort";
import { EMPTY_LIBRARY_QUERY, type LibraryQuery, paperMatchesQuery } from "./libraryQuery";
import { BundleIndex } from "../paper/BundleIndex";
import { legacyExtractUri } from "../paper/bundle";
import { IndexedPdf, PdfIndex } from "./PdfIndex";
import { PaperItem } from "./PaperItem";

const QUERY_STORAGE_KEY = "papershelf.libraryQuery";

export class PaperLibraryProvider implements vscode.TreeDataProvider<vscode.TreeItem> {
  private readonly _onDidChangeTreeData = new vscode.EventEmitter<vscode.TreeItem | undefined | void>();
  readonly onDidChangeTreeData = this._onDidChangeTreeData.event;

  private query: LibraryQuery = { ...EMPTY_LIBRARY_QUERY };

  constructor(
    private readonly index: PdfIndex,
    private readonly bundleIndex: BundleIndex,
    private readonly context?: vscode.ExtensionContext,
  ) {
    const saved = context?.workspaceState.get<LibraryQuery>(QUERY_STORAGE_KEY);
    if (saved) {
      this.query = { ...EMPTY_LIBRARY_QUERY, ...saved };
    }
    index.onDidChange(() => this.refresh());
    bundleIndex.onDidChange(() => this.refresh());
  }

  getQuery(): LibraryQuery {
    return { ...this.query };
  }

  setQuery(patch: Partial<LibraryQuery>): void {
    this.query = { ...this.query, ...patch };
    if (patch.text !== undefined && patch.text.trim() === "") {
      this.query.text = "";
    }
    void this.context?.workspaceState.update(QUERY_STORAGE_KEY, this.query);
    this.refresh();
  }

  clearQuery(): void {
    this.query = { ...EMPTY_LIBRARY_QUERY };
    void this.context?.workspaceState.update(QUERY_STORAGE_KEY, this.query);
    this.refresh();
  }

  refresh(): void {
    this._onDidChangeTreeData.fire();
  }

  getFilterStatus(): string | undefined {
    const parts: string[] = [];
    if (this.query.text.trim()) {
      parts.push(`Search: ${this.query.text.trim()}`);
    }
    if (this.query.category) {
      parts.push(
        this.query.category === UNCATEGORIZED_KEY ? "Category: (none)" : `Category: ${this.query.category}`,
      );
    }
    if (this.query.tag) {
      parts.push(`Tag: ${this.query.tag}`);
    }
    return parts.length ? parts.join(" · ") : undefined;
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
      if (folders.length === 1 && getLibraryGroupBy() === "category") {
        return this.categoryChildren(folders[0]);
      }
      return folders.map((folder) => new WorkspaceRootItem(folder));
    }

    const groupBy = getLibraryGroupBy();
    const mode = getLibraryDisplayMode();

    if (element instanceof WorkspaceRootItem) {
      if (groupBy === "category") {
        return this.categoryChildren(element.folder);
      }
      const pdfs = this.filterPdfs(this.index.getPdfs(element.folder));
      if (mode === "list") {
        return Promise.all(pdfs.map((pdf) => this.makePaperItem(pdf)));
      }
      return this.childrenAt(element.folder, "", pdfs);
    }

    if (element instanceof CategoryItem) {
      const pdfs = this.papersInCategory(element.folder, element.categoryKey);
      return Promise.all(pdfs.map((pdf) => this.makePaperItem(pdf)));
    }

    if (element instanceof FolderItem) {
      const pdfs = this.filterPdfs(this.index.getPdfs(element.folder));
      return this.childrenAt(element.folder, element.relativeDir, pdfs);
    }

    return [];
  }

  private async categoryChildren(folder: vscode.WorkspaceFolder): Promise<vscode.TreeItem[]> {
    const pdfs = this.filterPdfs(this.index.getPdfs(folder), true);
    const byCategory = new Map<string, IndexedPdf[]>();
    const uncategorized: IndexedPdf[] = [];

    for (const pdf of pdfs) {
      const cat = this.bundleIndex.getSummary(pdf.uri)?.category?.trim();
      if (!cat) {
        uncategorized.push(pdf);
        continue;
      }
      const list = byCategory.get(cat) ?? [];
      list.push(pdf);
      byCategory.set(cat, list);
    }

    const categories = [...byCategory.keys()].sort((a, b) =>
      a.localeCompare(b, undefined, { sensitivity: "base" }),
    );

    const items: CategoryItem[] = categories.map(
      (label) => new CategoryItem(folder, label, label, byCategory.get(label)?.length ?? 0),
    );

    if (uncategorized.length > 0) {
      items.push(
        new CategoryItem(folder, UNCATEGORIZED_KEY, "Uncategorized", uncategorized.length),
      );
    }

    return items;
  }

  private papersInCategory(folder: vscode.WorkspaceFolder, categoryKey: string): IndexedPdf[] {
    const scoped: LibraryQuery = {
      ...this.query,
      category: categoryKey,
    };
    return this.index
      .getPdfs(folder)
      .filter((pdf) => paperMatchesQuery(pdf, this.bundleIndex.getSummary(pdf.uri), scoped));
  }

  private filterPdfs(pdfs: IndexedPdf[], skipCategoryScope = false): IndexedPdf[] {
    const scoped = skipCategoryScope ? { ...this.query, category: undefined } : this.query;
    const filtered = pdfs.filter((pdf) =>
      paperMatchesQuery(pdf, this.bundleIndex.getSummary(pdf.uri), scoped),
    );
    return this.sortPdfList(filtered);
  }

  private sortPdfList(pdfs: IndexedPdf[]): IndexedPdf[] {
    const { librarySortKey, librarySortDirection } = getConfig();
    const sortable = pdfs.map((pdf) => ({
      relativePath: pdf.relativePath,
      summary: this.bundleIndex.getSummary(pdf.uri),
      pdf,
    }));
    const sorted = sortPapers(sortable, librarySortKey, librarySortDirection);
    return sorted.map((row) => row.pdf);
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
    const summary = this.bundleIndex.getSummary(pdf.uri);
    const [title, legacyExtract] = await Promise.all([
      this.bundleIndex.resolveTitle(pdf.uri),
      summary?.hasExtract ? Promise.resolve(undefined) : legacyExtractUri(pdf.uri),
    ]);
    const badge = this.bundleIndex.getDescription(pdf.uri);
    const metaBadge = formatOrganizeBadge(summary);
    const description = [metaBadge, badge].filter(Boolean).join(" · ") || undefined;

    return new PaperItem(
      pdf.uri,
      description,
      title,
      {
        hasExtract: Boolean(summary?.hasExtract || legacyExtract),
        translationSuffixes: summary?.translationSuffixes ?? [],
      },
    );
  }
}

function formatOrganizeBadge(summary: ReturnType<BundleIndex["getSummary"]>): string | undefined {
  if (!summary) {
    return undefined;
  }
  const parts: string[] = [];
  if (summary.category?.trim()) {
    parts.push(summary.category.trim());
  }
  if (summary.tags.length > 0) {
    parts.push(summary.tags.slice(0, 3).join(", "));
  }
  return parts.length ? parts.join(" · ") : undefined;
}
