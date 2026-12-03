import * as vscode from "vscode";
import { exportBibTeXLibrary, resolveBibKey, formatBibTeXEntry } from "../export/bibtex";
import { exportRisLibrary } from "../export/ris";
import { formatApaCitation, formatIeeeInText } from "../export/citationText";
import type { PaperLibraryProvider } from "../library/PaperLibraryProvider";
import { buildCatalog } from "../library/libraryCatalog";
import { findDuplicateGroups } from "../library/duplicates";
import {
  parseSmartCollectionStore,
  slugCollectionId,
  upsertSmartCollection,
  removeSmartCollection,
  type SmartCollection,
} from "../library/smartCollections";
import { PaperItem } from "../library/PaperItem";
import type { BundleIndex } from "../paper/BundleIndex";
import type { PdfIndex } from "../library/PdfIndex";
import {
  clampRating,
  ensureManifest,
  touchManifestModified,
  writeManifest,
  type PaperManifest,
  type ReadStatus,
} from "../paper/bundle";
import { generateCiteKey } from "../metadata/citeKey";

const SMART_COLLECTIONS_KEY = "papershelf.smartCollections";

let deps: {
  pdfIndex: PdfIndex;
  bundleIndex: BundleIndex;
  libraryProvider: PaperLibraryProvider;
  context: vscode.ExtensionContext;
} | undefined;

export function attachBibliography(context: {
  pdfIndex: PdfIndex;
  bundleIndex: BundleIndex;
  libraryProvider: PaperLibraryProvider;
  context: vscode.ExtensionContext;
}): void {
  deps = context;
}

function collectAllPapers() {
  if (!deps) {
    return [];
  }
  const folders = vscode.workspace.workspaceFolders ?? [];
  const pdfs = folders.flatMap((f) => deps!.pdfIndex.getPdfs(f));
  return buildCatalog(pdfs, (pdf) => deps!.bundleIndex.getSummary(pdf.uri), deps.libraryProvider.getQuery());
}

export async function exportLibraryBibTeX(): Promise<void> {
  const items = collectAllPapers().map((p) => ({ relativePath: p.relativePath, summary: p.summary ?? { hasExtract: false, translationSuffixes: [], tags: [], keywords: [] } }));
  const content = exportBibTeXLibrary(items);
  await writeExportDocument("papershelf-library.bib", content, "bibtex");
}

export async function exportLibraryRis(): Promise<void> {
  const items = collectAllPapers().map((p) => ({ relativePath: p.relativePath, summary: p.summary ?? { hasExtract: false, translationSuffixes: [], tags: [], keywords: [] } }));
  const content = exportRisLibrary(items);
  await writeExportDocument("papershelf-library.ris", content, "ris");
}

export async function copyPaperBibTeX(item?: PaperItem | vscode.Uri): Promise<void> {
  const ref = await paperRef(item);
  if (!ref) {
    return;
  }
  const used = new Set<string>();
  const key = resolveBibKey(ref, used);
  const text = formatBibTeXEntry(ref, key);
  await vscode.env.clipboard.writeText(text);
  void vscode.window.showInformationMessage(`PaperShelf: copied BibTeX (@${key}).`);
}

export async function copyPaperCitation(item?: PaperItem | vscode.Uri): Promise<void> {
  const ref = await paperRef(item);
  if (!ref?.summary) {
    return;
  }
  const style = await vscode.window.showQuickPick(
    [
      { label: "APA", id: "apa" },
      { label: "IEEE in-text", id: "ieee" },
    ],
    { title: "Citation style" },
  );
  if (!style) {
    return;
  }
  const used = new Set<string>();
  const key = resolveBibKey(ref, used);
  const text =
    style.id === "ieee" ? formatIeeeInText(ref.summary) : formatApaCitation(ref.summary, key);
  await vscode.env.clipboard.writeText(text);
  void vscode.window.showInformationMessage("PaperShelf: citation copied to clipboard.");
}

export async function findDuplicatePapersCommand(): Promise<void> {
  const items = collectAllPapers().map((p) => ({
    id: p.pdfUriKey,
    relativePath: p.relativePath,
    summary: p.summary,
  }));
  const groups = findDuplicateGroups(items);
  if (groups.length === 0) {
    void vscode.window.showInformationMessage("PaperShelf: no duplicate groups found.");
    return;
  }
  const doc = groups
    .map((g) => `## ${g.reason.toUpperCase()}: ${g.key}\n${g.items.map((i) => `- ${i.relativePath}`).join("\n")}`)
    .join("\n\n");
  const uri = await vscode.workspace.openTextDocument({ content: doc, language: "markdown" });
  await vscode.window.showTextDocument(uri, { preview: true });
}

export async function saveSmartCollectionCommand(): Promise<void> {
  if (!deps) {
    return;
  }
  const name = await vscode.window.showInputBox({
    title: "Save smart collection",
    prompt: "Name (stores current library filters)",
    validateInput: (v) => (v.trim() ? undefined : "Name required"),
  });
  if (!name?.trim()) {
    return;
  }
  const store = loadSmartCollections();
  const entry: SmartCollection = {
    id: slugCollectionId(name.trim()),
    name: name.trim(),
    query: deps.libraryProvider.getQuery(),
  };
  saveSmartCollections(upsertSmartCollection(store, entry));
  void vscode.window.showInformationMessage(`PaperShelf: saved smart collection "${entry.name}".`);
}

export async function applySmartCollectionCommand(): Promise<void> {
  const store = loadSmartCollections();
  if (store.collections.length === 0) {
    void vscode.window.showInformationMessage("PaperShelf: no smart collections. Save one from the current filters.");
    return;
  }
  const picked = await vscode.window.showQuickPick(
    store.collections.map((c) => ({ label: c.name, collection: c })),
    { title: "Apply smart collection" },
  );
  if (!picked) {
    return;
  }
  deps?.libraryProvider.setQuery(picked.collection.query);
}

export async function deleteSmartCollectionCommand(): Promise<void> {
  const store = loadSmartCollections();
  const picked = await vscode.window.showQuickPick(
    store.collections.map((c) => ({ label: c.name, id: c.id })),
    { title: "Delete smart collection" },
  );
  if (!picked) {
    return;
  }
  saveSmartCollections(removeSmartCollection(store, picked.id));
}

export async function setReadStatusCommand(item?: PaperItem | vscode.Uri): Promise<void> {
  const bundle = await loadBundle(item);
  if (!bundle) {
    return;
  }
  const picked = await vscode.window.showQuickPick(
    [
      { label: "Unread", value: "unread" as ReadStatus },
      { label: "Reading", value: "reading" as ReadStatus },
      { label: "Read", value: "read" as ReadStatus },
    ],
    { title: "Reading status" },
  );
  if (!picked) {
    return;
  }
  bundle.manifest.readStatus = picked.value;
  touchManifestModified(bundle.manifest);
  await persist(bundle);
}

export async function setRatingCommand(item?: PaperItem | vscode.Uri): Promise<void> {
  const bundle = await loadBundle(item);
  if (!bundle) {
    return;
  }
  const picked = await vscode.window.showQuickPick(
    [0, 1, 2, 3, 4, 5].map((n) => ({ label: n === 0 ? "(No rating)" : `${"★".repeat(n)}`, value: n })),
    { title: "Rating" },
  );
  if (picked === undefined) {
    return;
  }
  bundle.manifest.rating = clampRating(picked.value);
  touchManifestModified(bundle.manifest);
  await persist(bundle);
}

export async function toggleFavoriteCommand(item?: PaperItem | vscode.Uri): Promise<void> {
  const bundle = await loadBundle(item);
  if (!bundle) {
    return;
  }
  bundle.manifest.favorite = !bundle.manifest.favorite;
  touchManifestModified(bundle.manifest);
  await persist(bundle);
}

export async function editPaperMetadataCommand(item?: PaperItem | vscode.Uri): Promise<void> {
  const bundle = await loadBundle(item);
  if (!bundle) {
    return;
  }
  const m = bundle.manifest;
  const fields = await vscode.window.showInputBox({
    title: "Bibliographic metadata",
    prompt: "Fields: year | doi | journal | citeKey (comma key=value)",
    value: [
      m.year ? `year=${m.year}` : "",
      m.doi ? `doi=${m.doi}` : "",
      m.journal ? `journal=${m.journal}` : "",
      m.citeKey ? `citeKey=${m.citeKey}` : "",
    ]
      .filter(Boolean)
      .join(", "),
  });
  if (fields === undefined) {
    return;
  }
  applyFieldPairs(m, fields);
  if (!m.citeKey?.trim()) {
    m.citeKey = generateCiteKey({
      authors: m.authors,
      year: m.year,
      title: m.title,
    });
  }
  touchManifestModified(m);
  await persist(bundle);
}

async function persist(bundle: {
  bundleDir: vscode.Uri;
  manifest: PaperManifest;
}): Promise<void> {
  await writeManifest(bundle.bundleDir, bundle.manifest);
  await deps?.bundleIndex.refreshAll();
  deps?.libraryProvider.refresh();
}

async function loadBundle(item?: PaperItem | vscode.Uri) {
  const pdfUri = await resolvePdf(item);
  if (!pdfUri) {
    void vscode.window.showWarningMessage("PaperShelf: select a paper in the Library.");
    return undefined;
  }
  return ensureManifest(pdfUri);
}

async function paperRef(item?: PaperItem | vscode.Uri) {
  const pdfUri = await resolvePdf(item);
  if (!pdfUri || !deps) {
    void vscode.window.showWarningMessage("PaperShelf: select a paper.");
    return undefined;
  }
  const summary = deps.bundleIndex.getSummary(pdfUri);
  const folder = vscode.workspace.getWorkspaceFolder(pdfUri);
  const rel = folder
    ? pdfUri.fsPath.slice(folder.uri.fsPath.length).replace(/^[/\\]/, "").split("\\").join("/")
    : pdfUri.fsPath;
  return {
    relativePath: rel,
    summary: summary ?? {
      hasExtract: false,
      translationSuffixes: [],
      tags: [],
      keywords: [],
    },
  };
}

function applyFieldPairs(manifest: import("../paper/bundle").PaperManifest, raw: string): void {
  for (const part of raw.split(",")) {
    const idx = part.indexOf("=");
    if (idx === -1) {
      continue;
    }
    const key = part.slice(0, idx).trim().toLowerCase();
    const value = part.slice(idx + 1).trim();
    if (!value) {
      continue;
    }
    switch (key) {
      case "year":
        manifest.year = value;
        break;
      case "doi":
        manifest.doi = value;
        break;
      case "journal":
        manifest.journal = value;
        break;
      case "volume":
        manifest.volume = value;
        break;
      case "issue":
        manifest.issue = value;
        break;
      case "pages":
        manifest.pages = value;
        break;
      case "citekey":
        manifest.citeKey = value;
        break;
      case "abstract":
        manifest.abstract = value;
        break;
      default:
        break;
    }
  }
}

async function writeExportDocument(name: string, content: string, language: string): Promise<void> {
  const folders = vscode.workspace.workspaceFolders;
  if (!folders?.length) {
    void vscode.window.showWarningMessage("PaperShelf: open a workspace folder to export.");
    return;
  }
  const uri = vscode.Uri.joinPath(folders[0].uri, name);
  await vscode.workspace.fs.writeFile(uri, Buffer.from(content, "utf8"));
  const doc = await vscode.workspace.openTextDocument(uri);
  await vscode.window.showTextDocument(doc, { preview: false });
  void vscode.window.showInformationMessage(`PaperShelf: exported ${language} → ${name}`);
}

function loadSmartCollections() {
  return parseSmartCollectionStore(deps?.context.workspaceState.get(SMART_COLLECTIONS_KEY));
}

function saveSmartCollections(store: ReturnType<typeof parseSmartCollectionStore>): void {
  void deps?.context.workspaceState.update(SMART_COLLECTIONS_KEY, store);
}

async function resolvePdf(item?: PaperItem | vscode.Uri): Promise<vscode.Uri | undefined> {
  if (item instanceof PaperItem) {
    return item.uri;
  }
  if (item instanceof vscode.Uri && item.fsPath.toLowerCase().endsWith(".pdf")) {
    return item;
  }
  const active = vscode.window.activeTextEditor?.document.uri;
  if (active?.fsPath.toLowerCase().endsWith(".pdf")) {
    return active;
  }
  return undefined;
}
