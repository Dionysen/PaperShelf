import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { bibtexEscape, exportBibTeXLibrary, formatBibTeXEntry } from "./bibtex";

describe("bibtex", () => {
  it("escapes braces", () => {
    assert.equal(bibtexEscape("a{b}c"), "a\\{b\\}c");
  });

  it("formats entry", () => {
    const text = formatBibTeXEntry(
      {
        relativePath: "papers/foo.pdf",
        summary: {
          hasExtract: true,
          translationSuffixes: [],
          tags: [],
          keywords: ["nlp"],
          title: "Test Paper",
          authors: "A. Author",
          year: "2024",
          doi: "10.1000/xyz",
        },
      },
      "author2024test",
    );
    assert.match(text, /@article\{author2024test,/);
    assert.match(text, /title = \{Test Paper\}/);
    assert.match(text, /doi = \{10\.1000\/xyz\}/);
  });

  it("exports library with unique keys", () => {
    const out = exportBibTeXLibrary([
      {
        relativePath: "a.pdf",
        summary: { hasExtract: false, translationSuffixes: [], tags: [], keywords: [], title: "Same", authors: "Ann A", year: "2020" },
      },
      {
        relativePath: "b.pdf",
        summary: { hasExtract: false, translationSuffixes: [], tags: [], keywords: [], title: "Same", authors: "Ann A", year: "2020" },
      },
    ]);
    assert.match(out, /@article\{a2020same,/);
    assert.match(out, /@article\{a2020same2,/);
  });
});
