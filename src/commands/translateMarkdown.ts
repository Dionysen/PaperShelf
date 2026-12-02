import * as path from "path";
import * as vscode from "vscode";
import { getMetadataUri } from "../config";
import { chunkMarkdownBody, splitFrontmatter } from "../translate/chunkMarkdown";
import { translateMarkdownChunk } from "../translate/openaiCompatible";
import { getTranslateSettings } from "../translate/settings";

/**
 * Translate an extracted PaperShelf markdown note into another markdown file.
 */
export async function translateMarkdown(uri?: vscode.Uri): Promise<void> {
  const sourceUri = await resolveMarkdownUri(uri);
  if (!sourceUri) {
    return;
  }

  const settings = await getTranslateSettings();
  if (!settings) {
    return;
  }

  const raw = Buffer.from(await vscode.workspace.fs.readFile(sourceUri)).toString("utf8");
  if (raw.trim().length === 0) {
    void vscode.window.showWarningMessage("PaperShelf: markdown is empty.");
    return;
  }

  const { frontmatter, body } = splitFrontmatter(raw);
  const chunks = chunkMarkdownBody(body, settings.chunkChars);
  if (chunks.length === 0) {
    void vscode.window.showWarningMessage("PaperShelf: nothing to translate in markdown body.");
    return;
  }

  const outUri = buildOutputUri(sourceUri, settings.fileSuffix);
  const controller = new AbortController();

  await vscode.window.withProgress(
    {
      location: vscode.ProgressLocation.Notification,
      title: `PaperShelf: translating ${path.basename(sourceUri.fsPath)}…`,
      cancellable: true,
    },
    async (progress, token) => {
      token.onCancellationRequested(() => controller.abort());

      try {
        const translatedChunks: string[] = [];
        for (let i = 0; i < chunks.length; i += 1) {
          if (token.isCancellationRequested) {
            return;
          }

          progress.report({
            message: `chunk ${i + 1}/${chunks.length}`,
            increment: i === 0 ? 0 : 100 / chunks.length,
          });

          const translated = await translateMarkdownChunk(chunks[i], settings, controller.signal);
          translatedChunks.push(translated);
        }

        const nextFrontmatter = updateFrontmatter(frontmatter, {
          translatedFrom: vscode.workspace.asRelativePath(sourceUri),
          translatedAt: new Date().toISOString(),
          targetLanguage: settings.targetLanguage,
          model: settings.model,
        });

        const output = [
          "---",
          nextFrontmatter,
          "---",
          "",
          translatedChunks.join("\n\n"),
          "",
        ].join("\n");

        await vscode.workspace.fs.writeFile(outUri, Buffer.from(output, "utf8"));
        const doc = await vscode.workspace.openTextDocument(outUri);
        await vscode.window.showTextDocument(doc, { preview: false });

        void vscode.window.showInformationMessage(
          `PaperShelf: translated ${chunks.length} chunk(s) → ${vscode.workspace.asRelativePath(outUri)}`,
        );
      } catch (error) {
        if (controller.signal.aborted || token.isCancellationRequested) {
          void vscode.window.showWarningMessage("PaperShelf: translation cancelled.");
          return;
        }
        const message = error instanceof Error ? error.message : String(error);
        void vscode.window.showErrorMessage(`PaperShelf: translate failed — ${message}`);
      }
    },
  );
}

async function resolveMarkdownUri(uri?: vscode.Uri): Promise<vscode.Uri | undefined> {
  if (uri?.fsPath.toLowerCase().endsWith(".md")) {
    return uri;
  }

  const active = vscode.window.activeTextEditor?.document.uri;
  if (active?.fsPath.toLowerCase().endsWith(".md")) {
    return active;
  }

  const metadataUri = getMetadataUri();
  const picked = await vscode.window.showOpenDialog({
    canSelectMany: false,
    defaultUri: metadataUri,
    filters: { Markdown: ["md"] },
    openLabel: "Select markdown to translate",
  });
  return picked?.[0];
}

function buildOutputUri(sourceUri: vscode.Uri, suffix: string): vscode.Uri {
  const ext = path.extname(sourceUri.fsPath);
  const base = path.basename(sourceUri.fsPath, ext);
  const cleanSuffix = suffix.replace(/^\./, "");
  const fileName = base.endsWith(`.${cleanSuffix}`)
    ? `${base}${ext}`
    : `${base}.${cleanSuffix}${ext}`;
  return vscode.Uri.joinPath(sourceUri, "..", fileName);
}

function updateFrontmatter(
  frontmatter: string | undefined,
  fields: Record<string, string>,
): string {
  const lines = (frontmatter ?? "")
    .split(/\r?\n/)
    .map((line) => line.trimEnd())
    .filter((line) => line.length > 0)
    .filter((line) => !/^(translatedFrom|translatedAt|targetLanguage|model)\s*:/.test(line));

  for (const [key, value] of Object.entries(fields)) {
    lines.push(`${key}: ${JSON.stringify(value)}`);
  }
  return lines.join("\n");
}
