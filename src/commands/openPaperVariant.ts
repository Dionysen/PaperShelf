import * as path from "path";
import * as vscode from "vscode";
import {
  findPdfForDocument,
  getExtractUri,
  getBundleDirForPdf,
  legacyExtractUri,
  readManifest,
  resolveVariantUri,
  type LastVariantKey,
} from "../paper/bundle";
import { getLastVariant, setLastVariant } from "../paper/lastVariant";
import { PaperItem } from "../library/PaperItem";
import { TRANSLATE_LANGUAGES } from "../translate/languages";

export async function openPaperRemembered(item?: PaperItem | vscode.Uri): Promise<void> {
  const pdfUri = await resolvePdfInput(item);
  if (!pdfUri) {
    void vscode.window.showWarningMessage("PaperShelf: no paper selected.");
    return;
  }
  const variant = getLastVariant(pdfUri);
  const target = await resolveVariantUri(pdfUri, variant);
  if (!target) {
    void vscode.window.showWarningMessage("PaperShelf: could not open paper.");
    return;
  }
  await vscode.commands.executeCommand("vscode.open", target);
}

export async function openPaperVariant(
  pdfOrItem?: PaperItem | vscode.Uri | vscode.TreeItem,
  variant?: LastVariantKey,
  forcePick?: boolean,
): Promise<void> {
  const pdfUri = await resolvePdfInput(pdfOrItem);
  if (!pdfUri) {
    const fromDoc = vscode.window.activeTextEditor?.document.uri;
    const resolved = fromDoc ? await findPdfForDocument(fromDoc) : undefined;
    if (!resolved) {
      void vscode.window.showWarningMessage(
        "PaperShelf: select a paper in the Library, or open its PDF / notes first.",
      );
      return;
    }
    return openPaperVariant(resolved, variant, forcePick);
  }

  let chosen = variant;
  if (forcePick || !chosen || !(await variantExists(pdfUri, chosen))) {
    if (forcePick || (chosen && !(await variantExists(pdfUri, chosen)))) {
      chosen = await pickVariant(pdfUri, chosen);
    } else if (!chosen) {
      chosen = await pickVariant(pdfUri);
    }
  }

  if (!chosen) {
    return;
  }

  const target = await resolveVariantUri(pdfUri, chosen);
  if (!target) {
    void vscode.window.showWarningMessage("PaperShelf: variant not available.");
    return;
  }

  await setLastVariant(pdfUri, chosen);
  await vscode.commands.executeCommand("vscode.open", target);
}

export async function switchActivePaperVariant(): Promise<void> {
  const active = vscode.window.activeTextEditor?.document.uri;
  if (!active) {
    void vscode.window.showWarningMessage("PaperShelf: no active editor.");
    return;
  }
  const pdfUri =
    active.fsPath.toLowerCase().endsWith(".pdf") ? active : await findPdfForDocument(active);
  if (!pdfUri) {
    void vscode.window.showWarningMessage("PaperShelf: active file is not part of a paper bundle.");
    return;
  }
  await openPaperVariant(pdfUri, undefined, true);
}

async function resolvePdfInput(
  item?: PaperItem | vscode.Uri | vscode.TreeItem,
): Promise<vscode.Uri | undefined> {
  if (item instanceof PaperItem) {
    return item.uri;
  }
  if (item instanceof vscode.Uri) {
    return item.fsPath.toLowerCase().endsWith(".pdf") ? item : await findPdfForDocument(item);
  }
  if (item && typeof item === "object") {
    const withUri = item as { uri?: vscode.Uri; resourceUri?: vscode.Uri };
    const candidate = withUri.uri ?? withUri.resourceUri;
    if (candidate instanceof vscode.Uri) {
      return candidate.fsPath.toLowerCase().endsWith(".pdf")
        ? candidate
        : await findPdfForDocument(candidate);
    }
  }
  return undefined;
}

async function variantExists(pdfUri: vscode.Uri, variant: LastVariantKey): Promise<boolean> {
  if (variant === "pdf") {
    return true;
  }
  const target = await resolveVariantUri(pdfUri, variant);
  return Boolean(target && !target.fsPath.toLowerCase().endsWith(".pdf"));
}

async function pickVariant(
  pdfUri: vscode.Uri,
  highlight?: LastVariantKey,
): Promise<LastVariantKey | undefined> {
  const bundleDir = await getBundleDirForPdf(pdfUri);
  const manifest = bundleDir ? await readManifest(bundleDir) : undefined;

  const items: Array<{ label: string; description?: string; variant: LastVariantKey }> = [
    { label: "PDF (source)", variant: "pdf" },
  ];

  let hasExtract = false;
  let extractDescription: string | undefined;
  if (bundleDir) {
    try {
      await vscode.workspace.fs.stat(getExtractUri(bundleDir, manifest));
      hasExtract = true;
      extractDescription = manifest?.extract ?? "extract.md";
    } catch {
      hasExtract = false;
    }
  }
  if (!hasExtract) {
    const legacy = await legacyExtractUri(pdfUri);
    hasExtract = Boolean(legacy);
    if (legacy) {
      extractDescription = path.basename(legacy.fsPath);
    }
  }
  if (hasExtract) {
    items.push({
      label: "Extracted Markdown",
      description: extractDescription ?? "extract.md",
      variant: "extract",
    });
  }

  if (manifest?.translations && bundleDir) {
    for (const [suffix, fileName] of Object.entries(manifest.translations)) {
      try {
        await vscode.workspace.fs.stat(vscode.Uri.joinPath(bundleDir, fileName));
        const lang = TRANSLATE_LANGUAGES.find((l) => l.fileSuffix === suffix);
        items.push({
          label: lang ? `Translation: ${lang.id}` : `Translation (${suffix})`,
          description: fileName,
          variant: suffix,
        });
      } catch {
        // missing file
      }
    }
  }

  const picked = await vscode.window.showQuickPick(items, {
    title: "PaperShelf: open as",
    placeHolder: highlight ? `Last: ${describeVariant(highlight)}` : undefined,
  });
  return picked?.variant;
}

function describeVariant(variant: LastVariantKey): string {
  if (variant === "pdf") {
    return "PDF";
  }
  if (variant === "extract") {
    return "Extracted Markdown";
  }
  const lang = TRANSLATE_LANGUAGES.find((l) => l.fileSuffix === variant);
  return lang ? lang.id : variant;
}
