import * as vscode from "vscode";
import { extractActivePaper, extractPaper } from "./commands/extractText";
import { openPaper } from "./commands/openPaper";
import { renameFromMetadata } from "./commands/renameFromMetadata";
import {
  clearTranslateApiKeyCommand,
  setTranslateApiKeyCommand,
} from "./commands/setTranslateApiKey";
import { translateMarkdown } from "./commands/translateMarkdown";
import { translateSelection } from "./commands/translateSelection";
import { PaperLibraryProvider } from "./library/PaperLibraryProvider";
import { PdfIndex } from "./library/PdfIndex";
import { initTranslateSecrets, migrateLegacyTranslateApiKey } from "./translate/secrets";

export function activate(context: vscode.ExtensionContext): void {
  initTranslateSecrets(context.secrets);
  void migrateLegacyTranslateApiKey();

  const pdfIndex = new PdfIndex();
  const libraryProvider = new PaperLibraryProvider(pdfIndex);

  context.subscriptions.push(
    pdfIndex,
    vscode.window.registerTreeDataProvider("papershelf.library", libraryProvider),
    vscode.commands.registerCommand("papershelf.refreshLibrary", () => void pdfIndex.rescanAll()),
    vscode.commands.registerCommand("papershelf.library.showAsList", () =>
      void vscode.workspace
        .getConfiguration("papershelf")
        .update("library.displayMode", "list", vscode.ConfigurationTarget.Workspace),
    ),
    vscode.commands.registerCommand("papershelf.library.showAsTree", () =>
      void vscode.workspace
        .getConfiguration("papershelf")
        .update("library.displayMode", "tree", vscode.ConfigurationTarget.Workspace),
    ),
    vscode.workspace.onDidChangeConfiguration((e) => {
      if (e.affectsConfiguration("papershelf.library.displayMode")) {
        libraryProvider.refresh();
      }
    }),
    vscode.commands.registerCommand("papershelf.openPaper", openPaper),
    vscode.commands.registerCommand("papershelf.renameFromMetadata", renameFromMetadata),
    vscode.commands.registerCommand("papershelf.extractActivePaper", extractActivePaper),
    vscode.commands.registerCommand("papershelf.extractPaper", extractPaper),
    vscode.commands.registerCommand("papershelf.translateMarkdown", translateMarkdown),
    vscode.commands.registerCommand("papershelf.translateSelection", translateSelection),
    vscode.commands.registerCommand("papershelf.setTranslateApiKey", setTranslateApiKeyCommand),
    vscode.commands.registerCommand("papershelf.clearTranslateApiKey", clearTranslateApiKeyCommand),
  );
}

export function deactivate(): void {
  // no-op
}
