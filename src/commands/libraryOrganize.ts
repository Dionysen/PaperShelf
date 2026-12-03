import * as vscode from "vscode";
import { PaperItem } from "../library/PaperItem";
import type { PaperLibraryProvider } from "../library/PaperLibraryProvider";
import type { BundleIndex } from "../paper/BundleIndex";
import {
  ensureManifest,
  getBundleDirForPdf,
  normalizeTags,
  touchManifestModified,
  writeManifest,
} from "../paper/bundle";

let libraryProvider: PaperLibraryProvider | undefined;
let bundleIndex: BundleIndex | undefined;

export function attachLibraryOrganize(deps: {
  provider: PaperLibraryProvider;
  index: BundleIndex;
}): void {
  libraryProvider = deps.provider;
  bundleIndex = deps.index;
}

export async function librarySearchCommand(): Promise<void> {
  const current = libraryProvider?.getQuery().text ?? "";
  const value = await vscode.window.showInputBox({
    title: "PaperShelf: search library",
    prompt: "Title, authors, keywords, tags, category, or file path",
    value: current,
    placeHolder: "e.g. transformer attention zh",
  });
  if (value === undefined) {
    return;
  }
  libraryProvider?.setQuery({ text: value.trim() });
}

export function libraryClearSearchCommand(): void {
  libraryProvider?.clearQuery();
}

export async function libraryFilterByTagCommand(): Promise<void> {
  const tags = bundleIndex?.getAllTags() ?? [];
  if (tags.length === 0) {
    void vscode.window.showInformationMessage("PaperShelf: no tags in the library yet. Use Set Tags on a paper.");
    return;
  }
  const picked = await vscode.window.showQuickPick(
    [{ label: "(All tags)", tag: "" }, ...tags.map((tag) => ({ label: tag, tag }))],
    { title: "PaperShelf: filter by tag", placeHolder: "Choose a tag" },
  );
  if (!picked) {
    return;
  }
  libraryProvider?.setQuery({ tag: picked.tag || undefined });
}

export async function setPaperCategoryCommand(item?: PaperItem | vscode.Uri): Promise<void> {
  const pdfUri = await resolvePdf(item);
  if (!pdfUri) {
    void vscode.window.showWarningMessage("PaperShelf: select a paper in the Library.");
    return;
  }

  const bundle = await ensureManifest(pdfUri);
  if (!bundle) {
    void vscode.window.showWarningMessage("PaperShelf: could not open manifest for this paper.");
    return;
  }

  const existing = bundleIndex?.getAllCategories() ?? [];
  const summary = bundleIndex?.getSummary(pdfUri);
  const current = summary?.category ?? bundle.manifest.category;

  const options = [
    { label: "(No category)", value: "" },
    ...existing.map((c) => ({ label: c, value: c })),
    { label: "Create new…", value: "__new__" },
  ];

  const picked = await vscode.window.showQuickPick(options, {
    title: "PaperShelf: set category",
    placeHolder: current ? `Current: ${current}` : "Uncategorized",
  });
  if (!picked) {
    return;
  }

  let next = picked.value;
  if (next === "__new__") {
    const created = await vscode.window.showInputBox({
      title: "New category",
      prompt: "e.g. Thesis / ML / To read",
      validateInput: (v) => (v.trim() ? undefined : "Category cannot be empty"),
    });
    if (!created?.trim()) {
      return;
    }
    next = created.trim();
  }

  bundle.manifest.category = next || undefined;
  touchManifestModified(bundle.manifest);
  await writeManifest(bundle.bundleDir, bundle.manifest);
  await bundleIndex?.refreshAll();
  libraryProvider?.refresh();

  void vscode.window.showInformationMessage(
    next ? `PaperShelf: category set to "${next}".` : "PaperShelf: category cleared.",
  );
}

export async function setPaperTagsCommand(item?: PaperItem | vscode.Uri): Promise<void> {
  const pdfUri = await resolvePdf(item);
  if (!pdfUri) {
    void vscode.window.showWarningMessage("PaperShelf: select a paper in the Library.");
    return;
  }

  const bundleDir = await getBundleDirForPdf(pdfUri);
  if (!bundleDir) {
    const ensured = await ensureManifest(pdfUri);
    if (!ensured) {
      return;
    }
  }

  const bundle = await ensureManifest(pdfUri);
  if (!bundle) {
    return;
  }

  const summary = bundleIndex?.getSummary(pdfUri);
  const currentTags = summary?.tags ?? bundle.manifest.tags ?? [];

  const known = bundleIndex?.getAllTags() ?? [];
  const items = known.map((tag) => ({
    label: tag,
    picked: currentTags.some((t) => t.toLowerCase() === tag.toLowerCase()),
  }));

  const selected = await vscode.window.showQuickPick(items, {
    title: "PaperShelf: edit tags",
    placeHolder: "Select tags (or Esc to keep only custom tags below)",
    canPickMany: true,
  });

  if (selected === undefined) {
    return;
  }

  let tags = selected.map((row) => row.label);

  const custom = await vscode.window.showInputBox({
    title: "PaperShelf: add tags",
    prompt: "Comma-separated new tags (optional)",
    placeHolder: "survey, diffusion",
  });
  if (custom?.trim()) {
    tags = [...tags, ...custom.split(/[,;]+/).map((t) => t.trim()).filter(Boolean)];
  }

  bundle.manifest.tags = normalizeTags(tags);
  touchManifestModified(bundle.manifest);
  await writeManifest(bundle.bundleDir, bundle.manifest);
  await bundleIndex?.refreshAll();
  libraryProvider?.refresh();

  void vscode.window.showInformationMessage(
    bundle.manifest.tags.length
      ? `PaperShelf: tags — ${bundle.manifest.tags.join(", ")}`
      : "PaperShelf: tags cleared.",
  );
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
