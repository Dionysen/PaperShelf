import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { bibEntryToRecord, parseBibTeX } from "./parseBibTeX";

const SAMPLE = `
@article{vaswani2017attention,
  title={Attention Is All You Need},
  author={Ashish Vaswani and Others},
  year={2017},
  doi={10.48550/arXiv.1706.03762},
  journal={NeurIPS},
}
`;

describe("parseBibTeX", () => {
  it("parses one entry", () => {
    const entries = parseBibTeX(SAMPLE);
    assert.equal(entries.length, 1);
    assert.equal(entries[0]?.citeKey, "vaswani2017attention");
    const record = bibEntryToRecord(entries[0]!);
    assert.match(record.title ?? "", /Attention/i);
    assert.equal(record.year, "2017");
    assert.match(record.doi ?? "", /arXiv/i);
  });
});
