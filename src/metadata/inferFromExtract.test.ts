import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { inferDoiFromText, yearFromPdfInfo } from "./pdfInferMeta";

describe("inferFromExtract", () => {
  it("finds doi", () => {
    assert.equal(
      inferDoiFromText("Published at https://doi.org/10.1038/nature12345"),
      "10.1038/nature12345",
    );
  });

  it("parses pdf year", () => {
    assert.equal(yearFromPdfInfo({ CreationDate: "D:20210401120000" }), "2021");
  });
});
