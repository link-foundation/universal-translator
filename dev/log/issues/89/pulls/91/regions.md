# UT-16.3 semantic line and region audit

Run from the repository root.

```sh
bun --smol experiments/issue-89/regions.mjs > /tmp/regions.jsonl
bun --smol test js/tests/{comment-mapping,region-mapping,semantic-mapping,issue-67-recovery}.test.js
```

The audit enumerates profiles from the language, edition, natural-language,
machine and query registries. It prints one JSON object per case and exits
with a failure status if any assertion fails. The JavaScript run produced
698 rows for 139 profiles. The six focused mapping and recovery suites passed 48 tests.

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
| Formal | 39 | 39 | 39 |
| Explicit editions | 19 | 19 | 19 |
| Natural | 73 | 73 | 73 |
| Machine | 7 | 7 | 7 |
| Query | 1 | 1 | 1 |

Previously, 77 profiles lacked exact argument regions. The natural
readers now track each token through indentation, quoted text and
grammatical normalization. Both tests include a Russian sentence after
a multibyte literal and CRLF. Blood and Kova now keep the source offsets
inside interpolations. Agda records each fetch in its generated main
expression. Several statements can still share one Agda line.

SQLite records the initializer and the actual uses of a state column.
It can inline repeated calls to a closed, bounded arithmetic helper with
inert arguments. The SQL check expects subtraction in the returned
JavaScript while retaining the original argument order and source lines.
The separate single-call test follows parameter bindings instead.

The additional SQL case uses a helper containing `17`, a declaration with
the same literal and a separate `17 - 17` subtraction. Inlining adds an
occurrence. Previously, each operand mapped to both output positions.
Both mappers now group occurrences across linked rows. When a single
row splits or several merge, balanced groups match in semantic order.
A four-operand case now produces four links instead of sixteen. Ambiguous
or unbalanced groups can still match multiple positions. Joining the
literal ranges through SQL gives zero-based output positions
`[[1, 2], [0], [3], [4], [5], [6], [7], [8]]`. All 31 reverse links
transpose when reusing the layout.

When an arithmetic helper computes `b - a + b`, the two equal arguments
in `delta(alpha, alpha)` have different roles. Replaying the parameter
bindings across the inlined SQLite expression gives the six source
occurrences the output positions `[[1], [0, 2], [4], [3, 5], [7], [6, 8]]`.
The regression covers single-expression helpers with unchanged statement
counts. It also checks that leaves keep separate identities when both
readers lack a range for the enclosing expression.

A second helper that returns its parameter unchanged previously disabled
argument tracking for every helper in the program. Both mappers now
accept a returned name when replaying SQL substitutions. The mixed
helper test follows the four uses of `alpha` through SQL and back to
positions `[[1], [0, 2], [3, 4], [5]]` in JavaScript.

Passing the compound argument `0 - alpha` twice also exposed false
links to the extra operands of the inlined helper. Both mappers now
replay the entire argument and accept only ranges found in the source.
The check covers repeated uses of the second argument and a single use
of the first. Nested calls and unused parameters still failed translation
in the probes.

The programs job runs all 698 checks. It now fails on missing references,
even when an entire sample has lost its detailed regions. This covers
the tested programs and does not establish precision for every production
or source-target pair.

## Partial recovery

A malformed declaration separates identical print statements in CRLF
input. All 132 non-machine profiles now keep the diagnostic linked to its
source and the prints linked to separate occurrences. R and Lua 5.1
previously assigned a generated helper line to the first print. Both
engines now check the whole helper definition before transferring
indentation. They discard lexical matches across helper boundaries and
keep explicit emission origins. All 132 recovered cases report zero
extra print owners. The regression also checks a user function that
shares a name with a generated helper.

The seven machine writers require complete programs. Their probe
checks that the reader rejects the input at line two.

SQL originally kept the diagnostic comment but dropped its mapping.
Repeating the invalid declaration also let layout matching attach the
last diagnostic to the preceding SELECT. Both engines now record the
validated recovery marker's row before replacing it. When merging
fallback lines, a diagnostic with known ownership keeps its assigned
source and target. The two repeated notes map back to byte offsets 18
and 54, with no extra link to the preceding print.

The paired semantic mapping tests check repeated arguments across all
profiles. The first hosted Rust run on the machine sample found a shared
LLVM origin. The reader attached the consuming call to both argument loads.
The loads now keep their own definitions. The WAT reader also registers
instruction positions after appending an implicit return, so moving the
instruction buffer cannot erase its positions. Hosted verification of
these changes is pending.

## Repeated intermediate operands

The chain `alpha - beta + alpha - alpha` needs four source occurrences
even though three refer to the same declaration. The reader recorded the
last expression range but lost inner binary ranges. Before the change,
81 of the 119 non-SQL base profiles lost at least one operand link.
Both engines retain the intermediate ranges. The JavaScript audit now
checks all four references through translation and back on every profile.

## Interpolated expressions

The same audit now follows four occurrences inside a string, including
two arguments of a subtraction. Initially all 139 profiles lost the source
references because only one quoting style connected its field parser to
the enclosing source. The nested parsers now shift token positions by
the field offset. Bash also records simple variables and substitutions.
Both engines have regression tests for Unicode, CRLF, tagged JavaScript
strings and triple-quoted Python strings. The JavaScript audit matched
all four occurrences on the return trip through every profile.

The field reader now records character boundaries through escape decoding,
quote doubling and CRLF normalization. It accepts a map only if the decoded
text matches the parser's token. The new cases in
`js/tests/scalar-interpolation-mapping.test.js` and its Rust counterpart
also cover a nested call with an escaped closing brace. Each repeated name
has one link to its counterpart. Rebuilding a single Nim `echo` argument
used to drop the origin of the surrounding interpolation and link each
name to the whole string as well. Both print rules now keep that origin.
To inspect node kinds and byte ranges without printing source text, set
`UT_TRACE_REGIONS=1` when running the JavaScript test. The trace is off
by default.

## Nested SQLite argument sites

The earlier arithmetic probe now accepts `delta(beta, delta(beta, alpha))`
with a helper returning its first parameter minus its second. The direct
planner previously rejected every argument containing a call. Each call
now has to pass the same closure, arity, parameter-use and purity checks,
including calls in sums, differences and products. The planner counts the
expanded tree before each substitution. The old limit of 32 nodes with
at most three nodes per operand gives a 96-node ceiling per result. A chain
of five doublings needs 63 nodes. A sixth would need 127 and is rejected.
The separate 64-call budget still applies.

`bun --smol test js/tests/{sqlite-flow,region-mapping,rosetta-sql-sequences}.test.js`
passed 68 tests. Both occurrences of `beta` link to their own SQLite columns.
With `alpha = 17` and `beta = 23`, Node and SQLite printed 17 for the
nested call and 9 for `delta(beta, 2 * delta(beta + 1, alpha))`.
Run `cargo test -j 1 --test sql_values bounded_nested_helpers` for the
paired test. Unused parameters still require a plan that evaluates all
arguments before the call.
