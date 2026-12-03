import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { PaperManifest } from "../paper/bundle";
import { applyPanelFieldsToManifest, manifestToPanelFields } from "./panelState";

function baseManifest(): PaperManifest {
  return {
    version: 1,
    id: "abc",
    pdf: "papers/x.pdf",
    displayName: "x",
  };
}

describe("panelState", () => {
  it("round-trips fields", () => {
    const m = baseManifest();
    m.title = "T";
    m.tags = ["a", "b"];
    const fields = manifestToPanelFields(m);
    assert.equal(fields.tags, "a, b");
    fields.title = "T2";
    fields.tags = "x, y";
    applyPanelFieldsToManifest(m, fields);
    assert.equal(m.title, "T2");
    assert.deepEqual(m.tags, ["x", "y"]);
  });
});
