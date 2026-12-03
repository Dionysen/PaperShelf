import * as vscode from "vscode";
import {
  findPdfForDocument,
  getBundleDirForPdf,
  getExtractUri,
  readManifest,
} from "./bundle";
import { setLastVariant } from "./lastVariant";

export function registerPaperVariantTracking(context: vscode.ExtensionContext): void {
  context.subscriptions.push(
    vscode.window.onDidChangeActiveTextEditor(async (editor) => {
      const uri = editor?.document.uri;
      if (!uri) {
        return;
      }

      const pdfUri = uri.fsPath.toLowerCase().endsWith(".pdf") ? uri : await findPdfForDocument(uri);
      if (!pdfUri) {
        return;
      }

      if (uri.fsPath.toLowerCase().endsWith(".pdf")) {
        await setLastVariant(pdfUri, "pdf");
        return;
      }

      const bundleDir = await getBundleDirForPdf(pdfUri);
      if (!bundleDir) {
        return;
      }

      const manifest = await readManifest(bundleDir);
      if (uri.toString() === getExtractUri(bundleDir, manifest).toString()) {
        await setLastVariant(pdfUri, "extract");
        return;
      }
      if (!manifest?.translations) {
        return;
      }
      for (const [suffix, fileName] of Object.entries(manifest.translations)) {
        if (uri.fsPath.endsWith(fileName)) {
          await setLastVariant(pdfUri, suffix);
          return;
        }
      }
    }),
  );
}
