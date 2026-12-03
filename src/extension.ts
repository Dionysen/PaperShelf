import * as vscode from "vscode";
import { extractActivePaper, extractPaper } from "./commands/extractText";
import {
  openPaperAsVariant,
  openPaperExtract,
  openPaperPdf,
  openPaperRemembered,
  openPaperTranslation,
  openPaperVariant,
  switchActivePaperVariant,
} from "./commands/openPaperVariant";
import { TRANSLATE_LANGUAGES } from "./translate/languages";
import { renameFromMetadata } from "./commands/renameFromMetadata";
import {
  clearTranslateApiKeyCommand,
  setTranslateApiKeyCommand,
} from "./commands/setTranslateApiKey";
import { translateMarkdown } from "./commands/translateMarkdown";
import { translateSelection } from "./commands/translateSelection";
import { PaperLibraryProvider } from "./library/PaperLibraryProvider";
import { PdfIndex } from "./library/PdfIndex";
import { BundleIndex } from "./paper/BundleIndex";
import { initLastVariantStore } from "./paper/lastVariant";
import { registerPaperVariantTracking } from "./paper/trackVariant";
import { initTranslateSecrets, migrateLegacyTranslateApiKey } from "./translate/secrets";

export function activate(context: vscode.ExtensionContext): void {
  initTranslateSecrets(context.secrets);
  void migrateLegacyTranslateApiKey();

  initLastVariantStore(context);
  registerPaperVariantTracking(context);
  const pdfIndex = new PdfIndex();
  const bundleIndex = new BundleIndex();
  const libraryProvider = new PaperLibraryProvider(pdfIndex, bundleIndex);

  context.subscriptions.push(
    pdfIndex,
    bundleIndex,
    vscode.window.registerTreeDataProvider("papershelf.library", libraryProvider),
    vscode.commands.registerCommand("papershelf.refreshLibrary", () => {
      void pdfIndex.rescanAll();
      void bundleIndex.refreshAll();
    }),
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
    vscode.commands.registerCommand("papershelf.openPaper", openPaperRemembered),
    vscode.commands.registerCommand("papershelf.openPaperPdf", openPaperPdf),
    vscode.commands.registerCommand("papershelf.openPaperExtract", openPaperExtract),
    vscode.commands.registerCommand("papershelf.openPaperTranslation", openPaperTranslation),
    vscode.commands.registerCommand("papershelf.openPaperAs", (item) => openPaperVariant(item, undefined, true)),
    ...TRANSLATE_LANGUAGES.map((lang) =>
      vscode.commands.registerCommand(
        `papershelf.openPaperTranslation.${lang.fileSuffix}`,
        (item?: unknown) => openPaperAsVariant(item as Parameters<typeof openPaperPdf>[0], lang.fileSuffix),
      ),
    ),
    vscode.commands.registerCommand("papershelf.switchPaperVariant", switchActivePaperVariant),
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
