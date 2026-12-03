import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { paperMatchesQuery } from "./libraryQuery";

describe("libraryQuery", () => {
  const pdf = { uri: { toString: () => "file:///x.pdf" } as import("vscode").Uri, relativePath: "papers/x.pdf" };
  const summary = {
    hasExtract: true,
    translationSuffixes: ["zh"],
    tags: ["survey"],
    keywords: ["transformer"],
    title: "Attention",
    authors: "Vaswani",
    readStatus: "unread" as const,
    rating: 4,
    favorite: true,
    doi: "10.1234/abc",
  };

  it("matches free-text search", () => {
    assert.equal(paperMatchesQuery(pdf, summary, { text: "transformer" }), true);
    assert.equal(paperMatchesQuery(pdf, summary, { text: "missing" }), false);
  });

  it("filters by tag and rating", () => {
    assert.equal(paperMatchesQuery(pdf, summary, { text: "", tag: "survey" }), true);
    assert.equal(paperMatchesQuery(pdf, summary, { text: "", minRating: 5 }), false);
    assert.equal(paperMatchesQuery(pdf, summary, { text: "", favoritesOnly: true }), true);
  });

  it("filters extract / translation flags", () => {
    assert.equal(paperMatchesQuery(pdf, summary, { text: "", hasExtract: true }), true);
    assert.equal(paperMatchesQuery(pdf, summary, { text: "", hasTranslation: true }), true);
  });
});
