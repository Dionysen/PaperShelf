import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { bibliographicFromExtractMarkdown } from "./extractMarkdownMeta";

const SAMPLE = `---
title: "Deep Learning"
authors: "Ann Lee"
keywords: ["ml", "vision"]
---

# Deep Learning

**Authors:** Ann Lee

## Abstract

We study nets.
`;

describe("extractFrontmatter", () => {
  it("reads yaml and body fallbacks", () => {
    const record = bibliographicFromExtractMarkdown(SAMPLE);
    assert.equal(record.title, "Deep Learning");
    assert.equal(record.authors, "Ann Lee");
    assert.deepEqual(record.keywords, ["ml", "vision"]);
    assert.match(record.abstract ?? "", /study nets/i);
  });
});
