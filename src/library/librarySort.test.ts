import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { sortPapers } from "./librarySort";

describe("librarySort", () => {
  const items = [
    { relativePath: "b.pdf", summary: { title: "Beta", year: "2020", hasExtract: false, translationSuffixes: [], tags: [], keywords: [] } },
    { relativePath: "a.pdf", summary: { title: "Alpha", year: "2019", hasExtract: false, translationSuffixes: [], tags: [], keywords: [] } },
  ];

  it("sorts by title ascending", () => {
    const sorted = sortPapers(items, "title", "asc");
    assert.deepEqual(sorted.map((i) => i.relativePath), ["a.pdf", "b.pdf"]);
  });

  it("sorts by year descending", () => {
    const sorted = sortPapers(items, "year", "desc");
    assert.deepEqual(sorted.map((i) => i.relativePath), ["b.pdf", "a.pdf"]);
  });
});
