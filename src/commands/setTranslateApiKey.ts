import * as vscode from "vscode";
import {
  clearTranslateApiKey,
  getTranslateApiKey,
  setTranslateApiKey,
} from "../translate/secrets";

export async function setTranslateApiKeyCommand(): Promise<void> {
  const existing = await getTranslateApiKey();
  const value = await vscode.window.showInputBox({
    title: "PaperShelf: Set Translate API Key",
    prompt: "API key is stored securely (SecretStorage) and never shown in Settings.",
    password: true,
    ignoreFocusOut: true,
    placeHolder: existing ? "••••••••  (enter new key to replace)" : "sk-...",
  });

  if (value === undefined) {
    return;
  }

  const trimmed = value.trim();
  if (!trimmed) {
    void vscode.window.showWarningMessage("PaperShelf: API key not changed (empty input).");
    return;
  }

  await setTranslateApiKey(trimmed);
  void vscode.window.showInformationMessage("PaperShelf: translate API key saved securely.");
}

export async function clearTranslateApiKeyCommand(): Promise<void> {
  const existing = await getTranslateApiKey();
  if (!existing) {
    void vscode.window.showInformationMessage("PaperShelf: no translate API key is stored.");
    return;
  }

  const confirm = await vscode.window.showWarningMessage(
    "Clear the stored PaperShelf translate API key?",
    { modal: true },
    "Clear",
  );
  if (confirm !== "Clear") {
    return;
  }

  await clearTranslateApiKey();
  void vscode.window.showInformationMessage("PaperShelf: translate API key cleared.");
}
