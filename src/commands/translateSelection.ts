import * as vscode from "vscode";

/**
 * Stub: translate editor selection, else clipboard text.
 * Full-text / in-PDF selection comes after text extraction & viewer bridge.
 */
export async function translateSelection(): Promise<void> {
  const editor = vscode.window.activeTextEditor;
  const selected = editor?.document.getText(editor.selection)?.trim();

  let source = selected;
  if (!source) {
    source = (await vscode.env.clipboard.readText()).trim();
  }

  if (!source) {
    void vscode.window.showWarningMessage(
      "PaperShelf: nothing to translate. Select text or copy to clipboard first.",
    );
    return;
  }

  const preview = source.length > 80 ? `${source.slice(0, 80)}…` : source;
  void vscode.window.showInformationMessage(
    `PaperShelf: translate stub (${source.length} chars): ${preview}`,
  );
}
