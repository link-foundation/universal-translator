# Pinned reader measurements

The JavaScript engine attempted `toMeta` on all 8,665 Python, JavaScript,
Go and Rust source blocks extracted from 1,793 cached catalog revisions.
The scan includes blocks without output and applies no size cap. A success
means that the reader returned a tree. The scan does not run code or verify
output, translation, or equivalence.

| Source | Blocks | Read before | Read after | Pages with a reading / available | Sample read after / sampled |
| ------ | -----: | ----------: | ---------: | -------------------------------: | --------------------------: |
| Python | 3,099 | 512 | 512 | 354 / 1,678 | 358 / 1,615 |
| JavaScript | 2,000 | 481 | 551 | 349 / 1,094 | 411 / 1,193 |
| Go | 2,086 | 284 | 284 | 240 / 1,600 | 164 / 1,061 |
| Rust | 1,480 | 164 | 183 | 160 / 1,221 | 134 / 729 |

The earlier probe took the first 710 pages in catalog order and limited
blocks to 32,768 JavaScript code units and 400 lines. Its reading rates are
higher in every language. For example, 411 of 1,193 JavaScript blocks in the
sample read successfully (34.5%), versus 551 of 2,000 overall (27.6%).

At `a7037e34`, 267 JavaScript blocks stopped at a comma after a statement
and 100 Rust blocks stopped at the word `crate`. At `f7435b52`, ordered
declaration lists and plain crate imports removed those first errors from
236 and 100 blocks respectively. Other unsupported syntax still blocked
many of them. Comparing the block traces showed 70 new JavaScript readings
and 19 new Rust readings with no previous success lost.

## Replay

Use the cached catalog inputs from `cache-pinned-revisions.mjs` and run the
following at each revision from the repository root.

```sh
node --max-old-space-size=96 experiments/issue-57-session/published-readers.mjs --trace
```

Compare stdout to [before](readers-before.json) and [after](readers-after.json).
Each report includes the first error per failed block grouped by diagnostic,
the count with paired output, and a digest over the ordered block identities,
language, source and reading result. The optional stderr trace identifies
blocks by page, revision and zero-based ordinal among the four languages on
that page. A second run reproduced the after report and trace byte for byte.
