import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { matchBibEntriesToLibrary } from "./matchBibliography";

describe("matchBibliography", () => {
  const targets = [
    {
      pdfUriKey: "file:///a.pdf",
      relativePath: "papers/foo.pdf",
      citeKey: "smith2020",
      doi: "10.1/abc",
      title: "Same Title Here",
    },
  ];

  it("matches by cite key", () => {
    const [row] = matchBibEntriesToLibrary(
      [{ entryType: "article", citeKey: "smith2020", fields: { title: "X" } }],
      targets,
    );
    assert.equal(row?.reason, "citeKey");
  });

  it("matches by doi", () => {
    const [row] = matchBibEntriesToLibrary(
      [{ entryType: "article", citeKey: "other", fields: { doi: "10.1/ABC" } }],
      targets,
    );
    assert.equal(row?.reason, "doi");
  });
});
