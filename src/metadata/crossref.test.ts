import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { mapCrossrefWork, normalizeDoiForApi, parseCrossrefResponse } from "./crossref";

describe("crossref", () => {
  it("normalizes doi", () => {
    assert.equal(normalizeDoiForApi("https://doi.org/10.1/ABC"), "10.1/ABC");
  });

  it("maps work", () => {
    const record = mapCrossrefWork({
      DOI: "10.1000/xyz",
      title: ["Hello World"],
      author: [{ given: "A", family: "Author" }],
      "container-title": ["Journal"],
      published: { "date-parts": [[2024, 3, 1]] },
      volume: "1",
      issue: "2",
      page: "3-10",
    });
    assert.equal(record.doi, "10.1000/xyz");
    assert.equal(record.year, "2024");
    assert.equal(record.authors, "A Author");
  });

  it("parses api envelope", () => {
    const record = parseCrossrefResponse({
      status: "ok",
      message: { title: ["T"], DOI: "10.2/y" },
    });
    assert.equal(record?.title, "T");
  });
});
