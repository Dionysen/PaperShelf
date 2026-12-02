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
import { initTranslateSecrets, migrateLegacyTranslateApiKey } from "./translate/secrets";

export function activate(context: vscode.ExtensionContext): void {
  initTranslateSecrets(context.secrets);
  void migrateLegacyTranslateApiKey();

  const libraryProvider = new PaperLibraryProvider();

  context.subscriptions.push(
    vscode.window.registerTreeDataProvider("papershelf.library", libraryProvider),
    vscode.commands.registerCommand("papershelf.refreshLibrary", () => libraryProvider.refresh()),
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
