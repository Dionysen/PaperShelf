import * as vscode from "vscode";

export const TRANSLATE_API_KEY_SECRET = "papershelf.translate.apiKey";

let secrets: vscode.SecretStorage | undefined;

export function initTranslateSecrets(storage: vscode.SecretStorage): void {
  secrets = storage;
}

export async function getTranslateApiKey(): Promise<string> {
  return (await secrets?.get(TRANSLATE_API_KEY_SECRET))?.trim() ?? "";
}

export async function setTranslateApiKey(apiKey: string): Promise<void> {
  if (!secrets) {
    throw new Error("SecretStorage is not initialized.");
  }
  const trimmed = apiKey.trim();
  if (!trimmed) {
    await secrets.delete(TRANSLATE_API_KEY_SECRET);
    return;
  }
  await secrets.store(TRANSLATE_API_KEY_SECRET, trimmed);
}

export async function clearTranslateApiKey(): Promise<void> {
  await secrets?.delete(TRANSLATE_API_KEY_SECRET);
}

/** One-time move from legacy plaintext setting into SecretStorage. */
export async function migrateLegacyTranslateApiKey(): Promise<void> {
  if (!secrets) {
    return;
  }

  const config = vscode.workspace.getConfiguration("papershelf");
  const legacy = config.get<string>("translate.apiKey", "")?.trim();
  if (!legacy) {
    return;
  }

  const existing = await secrets.get(TRANSLATE_API_KEY_SECRET);
  if (!existing) {
    await secrets.store(TRANSLATE_API_KEY_SECRET, legacy);
  }

  await config.update("translate.apiKey", undefined, vscode.ConfigurationTarget.Workspace);
  await config.update("translate.apiKey", undefined, vscode.ConfigurationTarget.Global);
}
