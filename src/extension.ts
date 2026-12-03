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
import { translateMarkdown, translatePaper } from "./commands/translateMarkdown";
import { translateSelection } from "./commands/translateSelection";
import {
  applySmartCollectionCommand,
  attachBibliography,
  copyPaperBibTeX,
  copyPaperCitation,
  deleteSmartCollectionCommand,
  editPaperMetadataCommand,
  exportLibraryBibTeX,
  exportLibraryRis,
  findDuplicatePapersCommand,
  saveSmartCollectionCommand,
  setRatingCommand,
  setReadStatusCommand,
  toggleFavoriteCommand,
} from "./commands/bibliography";
import {
  attachImportBibliography,
  fetchDoiMetadataCommand,
  importBibliographyFileCommand,
} from "./commands/importBibliography";
import {
  attachLibraryOrganize,
  libraryClearSearchCommand,
  libraryFilterByTagCommand,
  librarySearchCommand,
  setPaperCategoryCommand,
  setPaperTagsCommand,
} from "./commands/libraryOrganize";
import { PaperLibraryProvider } from "./library/PaperLibraryProvider";
import { PdfIndex } from "./library/PdfIndex";
import { BundleIndex } from "./paper/BundleIndex";
import { initLastVariantStore } from "./paper/lastVariant";
import { registerPaperVariantTracking } from "./paper/trackVariant";
import { initTranslateSecrets, migrateLegacyTranslateApiKey } from "./translate/secrets";
import { MetadataPanelProvider } from "./metadata/MetadataPanelProvider";

export function activate(context: vscode.ExtensionContext): void {
  initTranslateSecrets(context.secrets);
  void migrateLegacyTranslateApiKey();

  initLastVariantStore(context);
  registerPaperVariantTracking(context);
  const pdfIndex = new PdfIndex();
  const bundleIndex = new BundleIndex();
  const libraryProvider = new PaperLibraryProvider(pdfIndex, bundleIndex, context);
  attachLibraryOrganize({ provider: libraryProvider, index: bundleIndex });
  attachBibliography({ pdfIndex, bundleIndex, libraryProvider, context });
  attachImportBibliography({ pdfIndex, bundleIndex, libraryProvider });

  const metadataPanel = new MetadataPanelProvider(context.extensionUri, bundleIndex, libraryProvider);
  metadataPanel.registerListeners(context);
  context.subscriptions.push(
    vscode.window.registerWebviewViewProvider(MetadataPanelProvider.viewType, metadataPanel, {
      webviewOptions: { retainContextWhenHidden: true },
    }),
  );

  const libraryTreeView = vscode.window.createTreeView("papershelf.library", {
    treeDataProvider: libraryProvider,
    showCollapseAll: true,
  });
  const syncLibraryMessage = (): void => {
    libraryTreeView.message = libraryProvider.getFilterStatus();
  };
  syncLibraryMessage();
  libraryProvider.onDidChangeTreeData(syncLibraryMessage);

  context.subscriptions.push(
    pdfIndex,
    bundleIndex,
    libraryTreeView,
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
    vscode.commands.registerCommand("papershelf.library.groupByFolder", () =>
      void vscode.workspace
        .getConfiguration("papershelf")
        .update("library.groupBy", "folder", vscode.ConfigurationTarget.Workspace),
    ),
    vscode.commands.registerCommand("papershelf.library.groupByCategory", () =>
      void vscode.workspace
        .getConfiguration("papershelf")
        .update("library.groupBy", "category", vscode.ConfigurationTarget.Workspace),
    ),
    vscode.commands.registerCommand("papershelf.library.search", librarySearchCommand),
    vscode.commands.registerCommand("papershelf.library.clearSearch", libraryClearSearchCommand),
    vscode.commands.registerCommand("papershelf.library.filterByTag", libraryFilterByTagCommand),
    vscode.commands.registerCommand("papershelf.setPaperCategory", setPaperCategoryCommand),
    vscode.commands.registerCommand("papershelf.setPaperTags", setPaperTagsCommand),
    vscode.commands.registerCommand("papershelf.exportLibraryBibTeX", exportLibraryBibTeX),
    vscode.commands.registerCommand("papershelf.exportLibraryRis", exportLibraryRis),
    vscode.commands.registerCommand("papershelf.copyPaperBibTeX", copyPaperBibTeX),
    vscode.commands.registerCommand("papershelf.copyCitation", copyPaperCitation),
    vscode.commands.registerCommand("papershelf.findDuplicatePapers", findDuplicatePapersCommand),
    vscode.commands.registerCommand("papershelf.saveSmartCollection", saveSmartCollectionCommand),
    vscode.commands.registerCommand("papershelf.applySmartCollection", applySmartCollectionCommand),
    vscode.commands.registerCommand("papershelf.deleteSmartCollection", deleteSmartCollectionCommand),
    vscode.commands.registerCommand("papershelf.setReadStatus", setReadStatusCommand),
    vscode.commands.registerCommand("papershelf.setRating", setRatingCommand),
    vscode.commands.registerCommand("papershelf.toggleFavorite", toggleFavoriteCommand),
    vscode.commands.registerCommand("papershelf.editPaperMetadata", editPaperMetadataCommand),
    vscode.commands.registerCommand("papershelf.importBibliography", importBibliographyFileCommand),
    vscode.commands.registerCommand("papershelf.fetchDoiMetadata", fetchDoiMetadataCommand),
    vscode.commands.registerCommand("papershelf.openMetadataPanel", () =>
      void vscode.commands.executeCommand("papershelf.metadata.focus"),
    ),
    vscode.workspace.onDidChangeConfiguration((e) => {
      if (
        e.affectsConfiguration("papershelf.library.displayMode") ||
        e.affectsConfiguration("papershelf.library.groupBy")
      ) {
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
    vscode.commands.registerCommand("papershelf.translatePaper", translatePaper),
    vscode.commands.registerCommand("papershelf.translateSelection", translateSelection),
    vscode.commands.registerCommand("papershelf.setTranslateApiKey", setTranslateApiKeyCommand),
    vscode.commands.registerCommand("papershelf.clearTranslateApiKey", clearTranslateApiKeyCommand),
  );
}

export function deactivate(): void {
  // no-op
}
