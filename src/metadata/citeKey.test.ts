import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ensureUniqueCiteKey, firstAuthorFamilyName, generateCiteKey, titleKeyToken } from "./citeKey";

describe("citeKey", () => {
  it("extracts first author family name", () => {
    assert.equal(firstAuthorFamilyName("Alice Smith, Bob Jones"), "smith");
    assert.equal(firstAuthorFamilyName("Ashish Vaswani et al."), "vaswani");
  });

  it("builds title token", () => {
    assert.equal(titleKeyToken("Attention Is All You Need"), "attention");
  });

  it("generates stable cite keys", () => {
    const key = generateCiteKey({
      authors: "Ashish Vaswani",
      year: "2017",
      title: "Attention Is All You Need",
    });
    assert.match(key, /^vaswani2017/);
  });

  it("deduplicates cite keys", () => {
    const used = new Set<string>(["smith2020note"]);
    assert.equal(ensureUniqueCiteKey("smith2020note", used), "smith2020note2");
  });
});
