import * as path from "path";
import * as vscode from "vscode";

const INVALID_CHARS_RE = /[\u0000-\u001f<>:"\/\\|?*]/g;
const WINDOWS_RESERVED = new Set([
  "CON",
  "PRN",
  "AUX",
  "NUL",
  "COM1",
  "COM2",
  "COM3",
  "COM4",
  "COM5",
  "COM6",
  "COM7",
  "COM8",
  "COM9",
  "LPT1",
  "LPT2",
  "LPT3",
  "LPT4",
  "LPT5",
  "LPT6",
  "LPT7",
  "LPT8",
  "LPT9",
]);

/** Turn paper title into a safe PDF basename (no extension). */
export function titleToPdfBasename(title: string, maxLength: number): string {
  let cleaned = title.replace(INVALID_CHARS_RE, " ").replace(/\s+/g, " ").trim();
  cleaned = cleaned.replace(/[.\s]+$/g, "").trim();
  if (!cleaned) {
    return "untitled-paper";
  }

  if (cleaned.length > maxLength) {
    const slice = cleaned.slice(0, maxLength);
    const lastSpace = slice.lastIndexOf(" ");
    cleaned = lastSpace > Math.floor(maxLength * 0.55) ? slice.slice(0, lastSpace) : slice;
    cleaned = cleaned.replace(/[\s.-]+$/g, "").trim() || slice.slice(0, maxLength).trim();
  }

  if (WINDOWS_RESERVED.has(cleaned.toUpperCase())) {
    cleaned = `${cleaned}-paper`;
  }
  return cleaned;
}

export async function resolveUniquePdfUri(
  directory: vscode.Uri,
  basename: string,
  keepUri?: vscode.Uri,
): Promise<vscode.Uri> {
  let candidate = vscode.Uri.joinPath(directory, `${basename}.pdf`);
  if (keepUri && pathsEqual(candidate, keepUri)) {
    return keepUri;
  }

  let index = 2;
  while (await exists(candidate)) {
    if (keepUri && pathsEqual(candidate, keepUri)) {
      return keepUri;
    }
    candidate = vscode.Uri.joinPath(directory, `${basename} (${index}).pdf`);
    index += 1;
  }
  return candidate;
}

export function patchMarkdownSourceField(markdown: string, sourceRelPath: string): string {
  const lines = markdown.split(/\r?\n/);
  let inFront = false;
  let seenClose = false;
  for (let i = 0; i < lines.length; i += 1) {
    if (i === 0 && lines[i].trim() === "---") {
      inFront = true;
      continue;
    }
    if (inFront && lines[i].trim() === "---") {
      seenClose = true;
      break;
    }
    if (inFront && /^source\s*:/.test(lines[i])) {
      lines[i] = `source: ${JSON.stringify(sourceRelPath)}`;
    }
  }
  if (!seenClose) {
    return markdown;
  }
  return lines.join("\n");
}

function pathsEqual(a: vscode.Uri, b: vscode.Uri): boolean {
  return path.normalize(a.fsPath).toLowerCase() === path.normalize(b.fsPath).toLowerCase();
}

async function exists(uri: vscode.Uri): Promise<boolean> {
  try {
    await vscode.workspace.fs.stat(uri);
    return true;
  } catch {
    return false;
  }
}

export function stemsEquivalent(a: string, b: string): boolean {
  return a.trim().toLowerCase() === b.trim().toLowerCase();
}

export function extractMarkdownFileName(stem: string): string {
  return `${stem}.md`;
}

export function translationMarkdownFileName(stem: string, languageSuffix: string): string {
  const clean = languageSuffix.replace(/^\./, "");
  return `${stem}.${clean}.md`;
}

export function stemFromExtractFileName(extractFile?: string): string | undefined {
  if (!extractFile?.toLowerCase().endsWith(".md")) {
    return undefined;
  }
  const stem = extractFile.slice(0, -3);
  return stem.length > 0 ? stem : undefined;
}
