import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  parseSmartCollectionStore,
  upsertSmartCollection,
  emptySmartCollectionStore,
  slugCollectionId,
} from "./smartCollections";

describe("smartCollections", () => {
  it("parses invalid store", () => {
    assert.deepEqual(parseSmartCollectionStore(null), emptySmartCollectionStore());
  });

  it("upserts collections sorted by name", () => {
    let store = emptySmartCollectionStore();
    store = upsertSmartCollection(store, { id: "b", name: "Beta", query: { text: "x" } });
    store = upsertSmartCollection(store, { id: "a", name: "Alpha", query: { text: "y" } });
    assert.deepEqual(store.collections.map((c) => c.name), ["Alpha", "Beta"]);
  });

  it("slugifies names", () => {
    assert.equal(slugCollectionId("To Read 2025"), "to-read-2025");
  });
});
