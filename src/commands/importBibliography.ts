import * as vscode from "vscode";
import { parseBibTeX } from "../import/parseBibTeX";
import { parseRis } from "../import/parseRis";
import { matchBibEntriesToLibrary, type LibraryMatchTarget } from "../import/matchBibliography";
import { bibEntryToRecord } from "../import/parseBibTeX";
import { risEntryToRecord } from "../import/parseRis";
import {
  mergeBibliographicIntoManifest,
  type BibliographicMergeMode,
  type BibliographicRecord,
} from "../metadata/bibliographicRecord";
import {
  crossrefUrl,
  normalizeDoiForApi,
  parseCrossrefResponse,
} from "../metadata/crossref";
import type { PaperLibraryProvider } from "../library/PaperLibraryProvider";
import type { BundleIndex } from "../paper/BundleIndex";
import type { PdfIndex } from "../library/PdfIndex";
import { PaperItem } from "../library/PaperItem";
import {
  ensureManifest,
  getBundleDirForPdf,
  readManifest,
  writeManifest,
} from "../paper/bundle";

let deps:
  | {
      pdfIndex: PdfIndex;
      bundleIndex: BundleIndex;
      libraryProvider: PaperLibraryProvider;
    }
  | undefined;

export function attachImportBibliography(context: {
  pdfIndex: PdfIndex;
  bundleIndex: BundleIndex;
  libraryProvider: PaperLibraryProvider;
}): void {
  deps = context;
}

export async function importBibliographyFileCommand(): Promise<void> {
  if (!deps) {
    return;
  }
  const picked = await vscode.window.showOpenDialog({
    canSelectMany: false,
    filters: { Bibliography: ["bib", "ris"] },
    title: "Import bibliography into matching papers",
  });
  if (!picked?.[0]) {
    return;
  }

  const mode = await pickMergeMode();
  if (!mode) {
    return;
  }

  const raw = Buffer.from(await vscode.workspace.fs.readFile(picked[0])).toString("utf8");
  const ext = picked[0].fsPath.toLowerCase().split(".").pop();

  const targets = buildLibraryTargets();
  let matched = 0;
  let unmatched = 0;
  const report: string[] = [];

  if (ext === "ris") {
    const entries = parseRis(raw);
    for (const entry of entries) {
      const record = risEntryToRecord(entry);
      const applied = await applyRecordToBestMatch(record, targets, mode);
      if (applied) {
        matched += 1;
        report.push(`✓ ${record.title ?? "(no title)"} → ${applied.relativePath} (${applied.reason})`);
      } else {
        unmatched += 1;
        report.push(`✗ ${record.title ?? "(no title)"} — no match`);
      }
    }
  } else {
    const entries = parseBibTeX(raw);
    const results = matchBibEntriesToLibrary(entries, targets);
    for (const row of results) {
      const record = bibEntryToRecord(row.entry);
      if (row.target) {
        const ok = await applyRecordToTarget(row.target, record, mode);
        if (ok) {
          matched += 1;
          report.push(`✓ @${row.entry.citeKey || "?"} → ${row.target.relativePath} (${row.reason})`);
        }
      } else {
        unmatched += 1;
        report.push(`✗ @${row.entry.citeKey || "?"} ${record.title ?? ""} — no match`);
      }
    }
  }

  await deps.bundleIndex.refreshAll();
  deps.libraryProvider.refresh();

  const summary = `PaperShelf: import done — ${matched} updated, ${unmatched} unmatched.`;
  void vscode.window.showInformationMessage(summary);
  const doc = await vscode.workspace.openTextDocument({
    content: `# Import report\n\n${summary}\n\n${report.join("\n")}\n`,
    language: "markdown",
  });
  await vscode.window.showTextDocument(doc, { preview: true });
}

export async function fetchDoiMetadataCommand(item?: PaperItem | vscode.Uri): Promise<void> {
  const bundle = await loadBundle(item);
  if (!bundle) {
    return;
  }

  let doi = bundle.manifest.doi?.trim();
  if (!doi) {
    doi = await vscode.window.showInputBox({
      title: "Fetch metadata (CrossRef)",
      prompt: "DOI",
      validateInput: (v) => (v.trim() ? undefined : "DOI required"),
    });
    if (!doi?.trim()) {
      return;
    }
  }

  const mode = await pickMergeMode();
  if (!mode) {
    return;
  }

  try {
    const record = await fetchCrossrefRecord(doi);
    if (!record) {
      void vscode.window.showWarningMessage("PaperShelf: CrossRef returned no metadata.");
      return;
    }
    const fields = mergeBibliographicIntoManifest(bundle.manifest, record, mode);
    await writeManifest(bundle.bundleDir, bundle.manifest);
    await deps?.bundleIndex.refreshAll();
    deps?.libraryProvider.refresh();
    void vscode.window.showInformationMessage(
      `PaperShelf: updated ${fields.length ? fields.join(", ") : "(no changes)"} from DOI.`,
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    void vscode.window.showErrorMessage(`PaperShelf: CrossRef failed — ${msg}`);
  }
}

export async function fetchCrossrefRecord(doi: string): Promise<BibliographicRecord | undefined> {
  const url = crossrefUrl(doi);
  const normalized = normalizeDoiForApi(doi);
  const response = await fetch(url, {
    headers: {
      Accept: "application/json",
      "User-Agent": "PaperShelf/0.1 (mailto:solongnight@outlook.com)",
    },
  });
  if (!response.ok) {
    throw new Error(`HTTP ${response.status} for DOI ${normalized}`);
  }
  const json = (await response.json()) as unknown;
  return parseCrossrefResponse(json);
}

function buildLibraryTargets(): LibraryMatchTarget[] {
  if (!deps) {
    return [];
  }
  const folders = vscode.workspace.workspaceFolders ?? [];
  const out: LibraryMatchTarget[] = [];
  for (const folder of folders) {
    for (const pdf of deps.pdfIndex.getPdfs(folder)) {
      const summary = deps.bundleIndex.getSummary(pdf.uri);
      out.push({
        pdfUriKey: pdf.uri.toString(),
        relativePath: pdf.relativePath,
        citeKey: summary?.citeKey,
        doi: summary?.doi,
        title: summary?.title,
      });
    }
  }
  return out;
}

async function applyRecordToTarget(
  target: LibraryMatchTarget,
  record: BibliographicRecord,
  mode: BibliographicMergeMode,
): Promise<boolean> {
  const pdfUri = vscode.Uri.parse(target.pdfUriKey);
  const bundleDir = await getBundleDirForPdf(pdfUri);
  if (!bundleDir) {
    return false;
  }
  const manifest = (await readManifest(bundleDir)) ?? (await ensureManifest(pdfUri))?.manifest;
  if (!manifest) {
    return false;
  }
  mergeBibliographicIntoManifest(manifest, record, mode);
  await writeManifest(bundleDir, manifest);
  return true;
}

async function applyRecordToBestMatch(
  record: BibliographicRecord,
  targets: LibraryMatchTarget[],
  mode: BibliographicMergeMode,
): Promise<{ relativePath: string; reason: string } | undefined> {
  const fakeEntry = {
    entryType: "journal",
    citeKey: record.citeKey ?? "",
    fields: {
      title: record.title ?? "",
      author: record.authors ?? "",
      doi: record.doi ?? "",
    },
  };
  const [match] = matchBibEntriesToLibrary([fakeEntry], targets).filter((r) => r.target);
  if (!match?.target) {
    return undefined;
  }
  await applyRecordToTarget(match.target, record, mode);
  return { relativePath: match.target.relativePath, reason: match.reason ?? "match" };
}

async function pickMergeMode(): Promise<BibliographicMergeMode | undefined> {
  const picked = await vscode.window.showQuickPick(
    [
      {
        label: "Fill empty fields only",
        description: "Keep existing manifest values",
        mode: "fill-empty" as const,
      },
      {
        label: "Overwrite from import",
        description: "Replace bibliographic fields",
        mode: "overwrite" as const,
      },
    ],
    { title: "Import merge mode" },
  );
  return picked?.mode;
}

async function loadBundle(item?: PaperItem | vscode.Uri) {
  const pdfUri = await resolvePdf(item);
  if (!pdfUri) {
    void vscode.window.showWarningMessage("PaperShelf: select a paper in the Library.");
    return undefined;
  }
  return ensureManifest(pdfUri);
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
