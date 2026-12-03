import * as vscode from "vscode";
import type { LastVariantKey } from "./bundle";

const STORAGE_KEY = "papershelf.lastVariantByPdf";

type VariantMap = Record<string, LastVariantKey>;

let context: vscode.ExtensionContext | undefined;

export function initLastVariantStore(extensionContext: vscode.ExtensionContext): void {
  context = extensionContext;
}

function readMap(): VariantMap {
  return context?.workspaceState.get<VariantMap>(STORAGE_KEY, {}) ?? {};
}

async function writeMap(map: VariantMap): Promise<void> {
  await context?.workspaceState.update(STORAGE_KEY, map);
}

export function getLastVariant(pdfUri: vscode.Uri): LastVariantKey {
  const map = readMap();
  return map[pdfUri.toString()] ?? "pdf";
}

export async function setLastVariant(pdfUri: vscode.Uri, variant: LastVariantKey): Promise<void> {
  const map = readMap();
  map[pdfUri.toString()] = variant;
  await writeMap(map);
}

export async function migrateLastVariant(oldPdfUri: vscode.Uri, newPdfUri: vscode.Uri): Promise<void> {
  const map = readMap();
  const key = oldPdfUri.toString();
  const variant = map[key];
  if (variant) {
    map[newPdfUri.toString()] = variant;
    delete map[key];
    await writeMap(map);
  }
}
