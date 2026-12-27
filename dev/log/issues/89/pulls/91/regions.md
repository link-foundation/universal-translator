# UT-16.3 semantic line and region audit

Run from the repository root.

```sh
node experiments/issue-89/regions.mjs > /tmp/regions.jsonl
node --test --test-concurrency=1 js/tests/{comment-mapping,region-mapping,semantic-mapping,issue-67-recovery}.test.js
```

The audit enumerates profiles from the language, edition, natural-language,
machine and query registries. It prints one JSON object per case and exits
with a failure status if any assertion fails. The JavaScript run produced
416 rows for 139 profiles. The four focused test files passed 32 tests.

## What the checks establish

The arithmetic and function-call samples start with two declarations and
print four results. Subtraction makes argument order observable. The calls
swap the arguments, repeat a call and pass one variable in both positions.
The audit reads the final output back into JavaScript, then composes the
two line maps. Both declarations and each print must reach their original
statement in order. A target row owned by just one of these statements
cannot lead to a different statement. The audit reports shared rows
separately because several source statements can occupy one output line.

Both directions check that each nonblank mapped line pair has a region,
each region starts on a mapped line pair, and each half-open range selects
nonempty text on UTF-8 boundaries. The `expansion` field counts target
lines for the two declarations followed by the four prints. For example,
one call expands to five mapped lines in WAT and eleven in ARM64.

For each exact identifier range, the audit joins the outgoing and returning
maps on intermediate byte ranges. Each match must return to the same
argument occurrence, including when two arguments are spelled identically.
Multiple instructions can belong to a single occurrence. The `references`
field counts distinct source references with this precision.

| Profile group | Arithmetic | Function calls | All eight references matched per sample |
| --- | ---: | ---: | ---: |
| Formal | 39 | 39 | 36 |
| Explicit editions | 19 | 19 | 19 |
| Natural | 73 | 73 | 0 |
| Machine | 7 | 7 | 7 |
| Query | 1 | 0 | 0 |

SQL supports the arithmetic sample. Its writer rejected the function
definition in the call sample. Agda, Blood, Kova, SQL and the 73 natural
profiles returned coarser regions. In Agda the generated main expression
puts all six statements on one line, so ownership is many-to-many. The
audit cannot establish individual reference precision for those 77
profiles or disambiguate all uses of shared lines.

## Partial recovery

A malformed declaration separates identical print statements in CRLF
input. All 132 non-machine profiles now keep the diagnostic linked to its
source and the prints linked to separate occurrences. R and Lua 5.1 each
also assign one generated helper line to the first print, reported as
`extra`. The seven machine writers require complete programs. Their probe
checks that the reader rejects the input at line two.

SQL originally kept the diagnostic comment but dropped its mapping.
Repeating the invalid declaration also let layout matching attach the
last diagnostic to the preceding SELECT. Both engines now record the
validated recovery marker's row before replacing it. When merging
fallback lines, a diagnostic with known ownership keeps its assigned
source and target. The two repeated notes map back to byte offsets 18
and 54, with no extra link to the preceding print.

Paired tests in the semantic mapping suites cover both the SQL case and
repeated arguments in every machine target. Rust execution is pending CI.
These probes sample JavaScript round trips and partial recovery. They do
not establish precision for every production or source-target pair.
