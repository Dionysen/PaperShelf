# PaperShelf

Manage research papers inside VS Code / Cursor.

Keeps PDF viewing to a dedicated viewer (e.g. `mathematic.vscode-pdf`). PaperShelf owns the library, rename, extract, and translation workflow.

## Install (GitHub Release)

Pushing a tag like `v0.1.0` makes CI package and publish a `.vsix`.

```bash
# Download the latest Release vsix (filename includes the version)
gh release download -R Dionysen/PaperShelf -p "*.vsix" --clobber

# VS Code / Cursor
code --install-extension ./papershelf-*.vsix
# or: cursor --install-extension ./papershelf-*.vsix
```

You can also download it from [Releases](https://github.com/Dionysen/PaperShelf/releases) and choose **Install from VSIX…** in the Extensions view.

## Status

Skeleton (`0.0.1`):

- Activity bar **Library**: recursive `**/*.pdf` per workspace root (cached index + file watchers); multi-root = one block each; **list** or **tree** via view title
- **Extract Active Paper** / **Extract Paper…**: PDF → `papers/.lit/<short-id>/extract.md` (+ `assets/`, `manifest.json`)
  - metadata: title / authors / affiliations / correspondence / simple summary / abstract / keywords
  - PDF outline → `## Contents` nested list; matching sections promoted to `##` / `###`
  - figures: bind `Figure N.` captions to embedded images (screenshot fallback); inline before captions in body
  - front-matter chrome & duplicate abstract/keywords removed
  - paragraph reflow; in-text `[n]` → `[n](#ref-n)` with anchored References list
- **Translate Markdown**: bundle `extract.md` → `<suffix>.md` in same folder; recorded in `manifest.json`
- **Open paper (remembered)**: sidebar uses last variant per PDF (PDF / extract / translation); **Switch Paper View** to pick explicitly
- **Translate Selection / Clipboard**: quick selection translate to a new markdown buffer
- Settings split into **Basic** / **AI**; API key via **Set Translate API Key** (SecretStorage, masked input)
- **Library (Zotero-like)**: categories, tags, favorites, ratings, read status; search & smart collections; sort; duplicate detection (DOI/title)
- **Export / cite**: BibTeX & RIS library export; copy APA/IEEE citation & per-paper BibTeX; cite keys in `manifest.json`
- **Import / enrich**: import `.bib` / `.ris` into matching PDFs (cite key, DOI, title, `file` field); **CrossRef DOI** metadata fetch per paper
- **Metadata panel**: draggable **PaperShelf → Metadata** webview; follows the active PDF / extract / translation; edit & save to `manifest.json`
- **Tests**: `npm test` (Node test runner, pure logic modules)
- Commands (stubs): rename from metadata

## Develop

```powershell
npm install
npm run compile
```

Then press **F5** (*Run Extension*) in this folder, or open a workspace that contains a `papers/` directory.

## Release

```bash
git tag v0.1.0
git push origin v0.1.0
```

GitHub Actions runs `npm run compile` → `vsce package` → creates a Release with the `.vsix`.

## Layout (planned)

```
workspace/
  papers/                 # PDF files (anywhere under workspace)
  papers/.lit/
    a3f9c2b1e4d0/          # SHA256(rel-path)[:12]
      manifest.json
      extract.md
      assets/
      zh.md
```

## License

MIT (to be confirmed)
