import * as vscode from "vscode";
import { translateMarkdownChunk } from "../translate/openaiCompatible";
import { getTranslateSettings } from "../translate/settings";

/**
 * Translate editor selection (fallback: clipboard) into a new Markdown buffer.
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

  const settings = await getTranslateSettings();
  if (!settings) {
    return;
  }

  await vscode.window.withProgress(
    {
      location: vscode.ProgressLocation.Notification,
      title: "PaperShelf: translating selection…",
    },
    async () => {
      try {
        const translated = await translateMarkdownChunk(source!, settings);
        const doc = await vscode.workspace.openTextDocument({
          language: "markdown",
          content: translated,
        });
        await vscode.window.showTextDocument(doc, { preview: false });
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        void vscode.window.showErrorMessage(`PaperShelf: translate failed — ${message}`);
      }
    },
  );
}
