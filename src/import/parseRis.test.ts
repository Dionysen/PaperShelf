import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parseRis, risEntryToRecord } from "./parseRis";

const SAMPLE = `TY  - JOUR
TI  - Sample Paper
AU  - Jane Doe
PY  - 2023
DO  - 10.5555/test
ER  -
`;

describe("parseRis", () => {
  it("parses record", () => {
    const entries = parseRis(SAMPLE);
    assert.equal(entries.length, 1);
    const record = risEntryToRecord(entries[0]!);
    assert.equal(record.title, "Sample Paper");
    assert.equal(record.year, "2023");
    assert.equal(record.authors, "Jane Doe");
  });
});
