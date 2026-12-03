import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { findDuplicateGroups, normalizeDoi, normalizeTitle } from "./duplicates";

describe("duplicates", () => {
  it("normalizes doi and title", () => {
    assert.equal(normalizeDoi("https://doi.org/10.1/ABC"), "10.1/abc");
    assert.equal(normalizeTitle("Attention: Is ALL You Need!!"), "attention is all you need");
  });

  it("finds doi and title groups", () => {
    const groups = findDuplicateGroups([
      {
        id: "1",
        relativePath: "a.pdf",
        summary: { title: "Same Title Here", doi: "10.1/x", hasExtract: false, translationSuffixes: [], tags: [], keywords: [] },
      },
      {
        id: "2",
        relativePath: "b.pdf",
        summary: { title: "Same Title Here", doi: "10.1/x", hasExtract: false, translationSuffixes: [], tags: [], keywords: [] },
      },
      {
        id: "3",
        relativePath: "c.pdf",
        summary: { title: "Unique", hasExtract: false, translationSuffixes: [], tags: [], keywords: [] },
      },
    ]);
    assert.equal(groups.length, 1);
    assert.equal(groups[0]?.reason, "doi");
    assert.equal(groups[0]?.items.length, 2);
  });
});
