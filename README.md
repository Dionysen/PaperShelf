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
- **Extract Active Paper** / **Extract Paper…**: PDF → `papers/.lit/<name>.md`
  - metadata: title / authors / affiliations / correspondence / simple summary / abstract / keywords
  - PDF outline → `## Contents` nested list; matching sections promoted to `##` / `###`
  - figures: bind `Figure N.` captions to embedded images (screenshot fallback); inline before captions in body
  - front-matter chrome & duplicate abstract/keywords removed
  - paragraph reflow; in-text `[n]` → `[n](#ref-n)` with anchored References list
- **Translate Markdown**: extracted `.md` → language-suffixed `.md` (DeepSeek / OpenAI / custom)
- **Translate Selection / Clipboard**: quick selection translate to a new markdown buffer
- Settings split into **Basic** / **AI**; API key via **Set Translate API Key** (SecretStorage, masked input)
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
  papers/                 # PDF files
  papers/.lit/            # metadata + extracted markdown notes
```

## License

MIT (to be confirmed)
