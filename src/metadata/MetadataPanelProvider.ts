import * as fs from "fs";
import * as vscode from "vscode";
import type { BundleIndex } from "../paper/BundleIndex";
import type { PaperLibraryProvider } from "../library/PaperLibraryProvider";
import {
  mergeBibliographicIntoManifest,
  type BibliographicMergeMode,
} from "./bibliographicRecord";
import { fetchCrossrefRecord } from "../commands/importBibliography";
import {
  applyPanelFieldsToManifest,
  manifestToPanelFields,
  type MetadataPanelFields,
} from "./panelState";
import {
  resolveActivePaperFromEditor,
  resolvePaperByPdfKey,
  resolvePaperForDocumentUri,
} from "./resolveActivePaper";
import { hydrateManifestForPanel } from "./hydrateManifest";
import { syncManifestToExtract } from "./extractFrontmatter";
import { touchManifestModified, writeManifest } from "../paper/bundle";

export class MetadataPanelProvider implements vscode.WebviewViewProvider {
  public static readonly viewType = "papershelf.metadata";

  private view?: vscode.WebviewView;
  private activePdfKey?: string;

  constructor(
    private readonly extensionUri: vscode.Uri,
    private readonly bundleIndex: BundleIndex,
    private readonly libraryProvider: PaperLibraryProvider,
  ) {}

  public resolveWebviewView(
    webviewView: vscode.WebviewView,
    _context: vscode.WebviewViewResolveContext,
    _token: vscode.CancellationToken,
  ): void {
    this.view = webviewView;
    webviewView.webview.options = {
      enableScripts: true,
      localResourceRoots: [vscode.Uri.joinPath(this.extensionUri, "media")],
    };

    const nonce = getNonce();
    webviewView.webview.html = this.getHtml(webviewView.webview, nonce);

    webviewView.webview.onDidReceiveMessage(async (message) => {
      try {
        await this.handleMessage(message);
      } catch (err) {
        const text = err instanceof Error ? err.message : String(err);
        this.post({ type: "error", message: text });
      }
    });

    webviewView.onDidChangeVisibility(() => {
      if (webviewView.visible) {
        void this.refresh();
      }
    });

    void this.refresh();
  }

  public async refresh(): Promise<void> {
    if (!this.view) {
      return;
    }
    const ctx = await resolveActivePaperFromEditor();
    if (!ctx) {
      this.activePdfKey = undefined;
      this.post({ type: "state", payload: undefined });
      return;
    }
    this.activePdfKey = ctx.pdfKey;
    const summary = this.bundleIndex.getSummary(ctx.pdfUri);
    const manifest = await hydrateManifestForPanel(ctx.bundleDir, ctx.pdfUri, summary, true);
    if (JSON.stringify(manifest) !== JSON.stringify(ctx.manifest)) {
      await this.bundleIndex.refreshAll();
    }
    this.post({
      type: "state",
      payload: {
        pdfKey: ctx.pdfKey,
        pdfRelativePath: ctx.pdfRelativePath,
        documentLabel: ctx.documentLabel,
        fields: manifestToPanelFields(manifest),
        hydratedNote:
          summary?.hasExtract && !manifest.doi
            ? "标题/作者/关键词已从提取稿补全；DOI/期刊等需在 manifest 中填写或 Fetch DOI。"
            : undefined,
      },
    });
  }

  public registerListeners(context: vscode.ExtensionContext): void {
    const bump = (): void => {
      void this.refresh();
    };
    context.subscriptions.push(
      this.bundleIndex.onDidChange(() => bump()),
      vscode.window.onDidChangeActiveTextEditor(() => bump()),
      vscode.window.tabGroups.onDidChangeTabs(() => bump()),
      vscode.workspace.onDidSaveTextDocument((doc) => {
        void resolvePaperForDocumentUri(doc.uri).then((paper) => {
          if (paper && paper.pdfKey === this.activePdfKey) {
            void this.refresh();
          }
        });
      }),
    );
  }

  private async handleMessage(message: WebviewMessage): Promise<void> {
    switch (message.type) {
      case "ready":
      case "reload":
        await this.refresh();
        return;
      case "save":
        await this.save(message);
        return;
      case "fetchDoi":
        await this.fetchDoi(message.pdfKey, message.doi);
        return;
      default:
        break;
    }
  }

  private async save(message: { pdfKey: string; fields: MetadataPanelFields; auto?: boolean }): Promise<void> {
    const ctx = await resolvePaperByPdfKey(message.pdfKey);
    if (!ctx || ctx.pdfKey !== message.pdfKey) {
      throw new Error("无法定位该文献，请先在编辑器中打开 PDF 或提取稿。");
    }
    const manifest = (await hydrateManifestForPanel(
      ctx.bundleDir,
      ctx.pdfUri,
      this.bundleIndex.getSummary(ctx.pdfUri),
      false,
    ));
    applyPanelFieldsToManifest(manifest, message.fields);
    touchManifestModified(manifest);
    await writeManifest(ctx.bundleDir, manifest);
    await syncManifestToExtract(ctx.bundleDir, manifest);
    await this.bundleIndex.refreshAll();
    this.libraryProvider.refresh();
    this.post({
      type: "saved",
      message: "已同步至 manifest 与提取稿。",
      auto: message.auto,
    });
    await this.refreshFromDisk(ctx, manifest);
  }

  private async refreshFromDisk(
    ctx: Awaited<ReturnType<typeof resolveActivePaperFromEditor>> & object,
    manifest: import("../paper/bundle").PaperManifest,
  ): Promise<void> {
    if (!ctx || !("pdfKey" in ctx)) {
      return;
    }
    this.post({
      type: "state",
      payload: {
        pdfKey: ctx.pdfKey,
        pdfRelativePath: ctx.pdfRelativePath,
        documentLabel: ctx.documentLabel,
        fields: manifestToPanelFields(manifest),
        resync: true,
      },
    });
  }

  private async fetchDoi(pdfKey: string, doiInput: string): Promise<void> {
    const ctx = await resolvePaperByPdfKey(pdfKey);
    if (!ctx || ctx.pdfKey !== pdfKey) {
      throw new Error("无法定位该文献。");
    }
    const doi = doiInput.trim() || ctx.manifest.doi?.trim();
    if (!doi) {
      throw new Error("Enter a DOI first.");
    }
    const record = await fetchCrossrefRecord(doi);
    if (!record) {
      throw new Error("CrossRef returned no data.");
    }
    const mode: BibliographicMergeMode = "fill-empty";
    const manifest = await hydrateManifestForPanel(
      ctx.bundleDir,
      ctx.pdfUri,
      this.bundleIndex.getSummary(ctx.pdfUri),
      false,
    );
    mergeBibliographicIntoManifest(manifest, record, mode);
    touchManifestModified(manifest);
    await writeManifest(ctx.bundleDir, manifest);
    await syncManifestToExtract(ctx.bundleDir, manifest);
    await this.bundleIndex.refreshAll();
    this.libraryProvider.refresh();
    this.post({ type: "saved", message: "已从 CrossRef 更新并同步。" });
    await this.refreshFromDisk(ctx, manifest);
  }

  private post(message: unknown): void {
    void this.view?.webview.postMessage(message);
  }

  private getHtml(webview: vscode.Webview, nonce: string): string {
    const htmlPath = vscode.Uri.joinPath(this.extensionUri, "media", "metadata-panel.html");
    const cssUri = webview.asWebviewUri(vscode.Uri.joinPath(this.extensionUri, "media", "metadata-panel.css"));
    let html = fs.readFileSync(htmlPath.fsPath, "utf8");
    html = html
      .replace(/{{cspSource}}/g, webview.cspSource)
      .replace(/{{nonce}}/g, nonce)
      .replace(/{{styleUri}}/g, cssUri.toString());
    return html;
  }
}

type WebviewMessage =
  | { type: "ready" | "reload" }
  | { type: "save"; pdfKey: string; fields: MetadataPanelFields; auto?: boolean }
  | { type: "fetchDoi"; pdfKey: string; doi: string };

function getNonce(): string {
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
  let out = "";
  for (let i = 0; i < 32; i += 1) {
    out += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return out;
}
