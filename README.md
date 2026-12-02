# PaperShelf

Manage research papers inside VS Code / Cursor.

Keeps PDF viewing to a dedicated viewer (e.g. `mathematic.vscode-pdf`). PaperShelf owns the library, rename, extract, and translation workflow.

## Status

Skeleton (`0.0.1`):

- Activity bar **Library** view (lists `papers/*.pdf`)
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

## Layout (planned)

```
workspace/
  papers/                 # PDF files
  papers/.lit/            # metadata + extracted markdown notes
```

## License

MIT (to be confirmed)
