# PaperShelf

Manage research papers inside VS Code / Cursor.

Keeps PDF viewing to a dedicated viewer (e.g. `mathematic.vscode-pdf`). PaperShelf owns the library, rename, extract, and translation workflow.

## Status

Skeleton (`0.0.1`):

- Activity bar **Library** view (lists `papers/*.pdf`)
- **Extract Active Paper** / **Extract Paper…**: PDF → `papers/.lit/<name>.md` (page-wise markdown)
- Commands (stubs): rename from metadata, translate selection/clipboard
- Settings: `papershelf.libraryPath`, `papershelf.metadataDir`, `papershelf.renamePattern`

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
