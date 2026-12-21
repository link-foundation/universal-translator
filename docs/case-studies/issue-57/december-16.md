# December 16 investigation of issue 57

[Issue 57](https://github.com/link-foundation/universal-translator/issues/57)
requires all tasks in all supported languages through both translators. The
[feedback](https://github.com/link-foundation/universal-translator/pull/58#issuecomment-7763469256)
also asks for automated grammar conversion and merging, translation of the
project itself and reuse of the two shared projects. [PR 58](https://github.com/link-foundation/universal-translator/pull/58)
is a draft. The inventory and native gates are required for acceptance.

## What was measured

The December 16 [catalog](data/task-catalog.jsonl) contains 1,364 programming
tasks and 429 draft tasks. The live comparison added
[Quarter square multiplication](https://rosettacode.org/wiki/Special:PermanentLink/422831).
The prior 1,792 revision pins are unchanged. The two translator listings
contain 123 textual profiles, including 71 controlled languages and 11
non-default editions. WebAssembly binary and JVM class inputs are separate.

At `890b0559`, 1,758 pages have no behavioral contract, 14 have partial
fixtures and 21 have all required fixture fields. In the 35 checked-in
contracts, the
[JavaScript audit](data/2026-12-16-continuation/audit-next.jsonl.gz)
tested 4,305 reference translations. Of those, 109 failed when writing,
reading or comparing results. All supplied independent textual and binary
sources passed recursive comparison and execution of the recovered JavaScript.
There are still 440 missing independent textual sources for these 35 pages.
The [verbose report](data/2026-12-16-continuation/audit-next.err.gz) gives
the failing revision, stage, target and first diagnostic. An inventory pass
only means that fixtures exist. Native execution and the Rust audit remain
separate requirements.

| Pinned task or group                                                                             | Evidence and remaining work                                                                                                                                                                                                                                                                                                                                               |
| ------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| File input/output                                                                                | 29 independent texts missing. Twenty-eight writers lack the required host operations. Carry exact byte reads, writes and relative paths into each runtime.                                                                                                                                                                                                                |
| Integer comparison and Palindrome detection                                                      | 46 and 47 texts missing. Each has 35 failing round trips. Provide line input and Unicode scalar indexing where missing, then verify the exact streams.                                                                                                                                                                                                                    |
| Sum of squares                                                                                   | Nine missing texts. Bash requires a real-number representation and SQL requires real arithmetic and array lowering. Check shortest round-tripping decimal output in each runtime.                                                                                                                                                                                         |
| String length and Hello world/Standard error                                                     | Each lacks an independent Swift 1 source. Check scalar counting and byte-exact stderr on a historical compiler.                                                                                                                                                                                                                                                           |
| Loops/Break                                                                                      | Requires a Swift 1 bounded-draw implementation and native replay.                                                                                                                                                                                                                                                                                                         |
| Loops/Foreach, Loops/Do-while, Repeat a string, Leap year, Even or odd, Sum digits of an integer | The missing text counts are 37, 42, 49, 42, 42 and 45. Each still fails generated SQLite round trip. Extend verified query lowering for these operations and add independent programs.                                                                                                                                                                                    |
| Quarter square multiplication                                                                    | 49 missing texts plus both binary formats. SQLite and Swift 1 lack this random-draw program. All 65,536 pairs pass the exhaustive arithmetic test. The contract replays ten draws of pairs, including endpoints, through JavaScript, Python, Ruby and the controlled profiles.                                                                                            |
| Seven terminal tasks                                                                             | All 123 textual profiles and both binary inputs passed JavaScript ontology and recovered behavior checks. Native observations covered JavaScript, Python, Ruby, C, SQLite, WebAssembly text, AArch64 and the two binary formats. These test terminal control bytes including the final line feed. Visual effects on a particular terminal are outside these observations. |

### Follow-up audit at `5ea05ded`

The [44-task report](data/2026-12-16-continuation/audit-44.jsonl.gz)
covers 5,412 JavaScript reference translations, all supplied independent
sources and both binary formats where supplied. Of these tasks, 33 have
complete fixtures and 11 are partial. There are 1,749 missing tasks.
The [inventory](data/2026-12-16-continuation/inventory-44.log.gz) therefore
reports 1,760 incomplete tasks. There are 436 missing textual sources
and [107 failed reference round trips](data/2026-12-16-continuation/audit-44.err.gz).
The missing Swift 1 examples for scalar count, stderr, loop breaks and
quarter squares account for the difference from `890b0559`. Two of these
also required new writer operations.

Nine pinned [integer searches](../../../examples/rosetta/integer-search/tasks.mjs)
now have complete fixtures. Each starts from a reference, a separately
authored Python solution and independently checked rows. A restricted
[test renderer](../../../experiments/issue-57-session/integer-fixtures.mjs)
turns the latter solution into controlled, textual and machine inputs.
It rejects unknown operations. The Java and WAT tools then generate
binary inputs. The JavaScript audit confirms recursive meaning in both
directions for all nine. [Native observations](data/2026-12-16-continuation/search-native.log.gz)
include JavaScript, Python, C, Ruby, WAT, AArch64 and the two binaries.
[SQLite](data/2026-12-16-continuation/flow-native.log.gz) also passed. Object
assembly on this AArch64 host cannot prove x86-64 execution.

### Prime sequence and loop audit at `a63a100b`

The [58-task audit](data/2026-12-16-continuation/audit-58.jsonl.gz)
covers 7,134 reference translations through JavaScript. The
[diagnostics](data/2026-12-16-continuation/audit-58.err.gz) give 106 failures.
Of these, 28 involve file input and output and 70 involve line input or
text operations. Sum of squares has two failures and six other tasks have
one each, all in SQL. All supplied independent inputs and binary fixtures
passed the JavaScript checks. The [inventory](data/2026-12-16-continuation/inventory-58.log.gz)
finds 48 complete fixture sets. Another 10 lack 394 independent textual
programs in total. Quarter square multiplication still lacks binary inputs.
There are 1,735 tasks without any contract.

The post-tested loop needs a mandatory first iteration. Its SQL control
flow uses a sentinel and a compound guard. The independent program prints
a counter and tests its remainder after the increment. All 123 profiles
passed the JavaScript audit, with [native checks](data/2026-12-16-continuation/post-native.log.gz)
for fifteen textual profiles and both binary formats.

The [first fourteen sequence checks](data/2026-12-16-continuation/seq-before.err.gz)
exposed 118 failures. Nested machine branches ended exactly at the range
update, a location the lifter rejected. The machine regression now accepts
that join and rejects a jump to the loop exit. Two sibling loops initialized
the same temporary in implicit-declaration languages. The writer assigned
that name out of scope in the second loop. The declaration pass now tracks
names introduced in each block. SQL needs a common column declared before
both blocks, in the order of its first assignment. Lastly, a chain of
Boolean tests came back from a machine branch ladder with right grouping.
The equivalence test accepts regrouping of the same operator and rejects
reordering or operator changes. The [native checks](data/2026-12-16-continuation/seq-native.log.gz)
covered seven textual profiles and both binaries on all fourteen tasks.
The expected rows use a sieve, number-theoretic identities and separate
searches as described in the [fixture notes](../../../examples/rosetta/README.md#integer-searches).

### Digit searches, lists and line input at `c4cb013a`

The [68-contract audit](data/2026-12-16-continuation/audit-68.jsonl.gz) at
`1a476487` found 62 complete fixture sets, six partial sets and 1,725
tasks without a contract. Of 8,364 JavaScript reference translations, 102
failed. The six incomplete tasks were missing 228 independent textual
inputs. All supplied independent inputs recovered the expected behavior
in JavaScript. This audit cannot verify every native runtime.

- The three previously partial list tasks gained 118 independent texts.
  Loops/Foreach uses indexed or native iteration. Leap year and Even or
  odd use conditional output. SQLite reads explicit row positions and
  orders results by those positions. Ada array declarations in a procedure
  must be retained for later indexing. Fortran's intrinsic `parity`
  requires escaping a user-defined function with that name. See
  [the Ada reproduction](data/2026-12-16-continuation/list-ada-before.log.gz)
  and [the new fixture audit](data/2026-12-16-continuation/list-after.jsonl.gz).
- Sum digits of an integer gained 45 independent texts, including integer
  division and a separate SQLite recurrence. A local initializer needs
  to run for each set of arguments. A mutation also exposed reassignment
  of JavaScript constants after type inference. Both readers now check
  assignments before lowering declarations. The [native probe](data/2026-12-16-continuation/digits-native.log.gz)
  exercised 18 textual profiles and both binary formats.
- Ten new contracts cover divisor lists, digit searches and prime factors.
  Each has a separate Python solution, a JavaScript reference and an
  independent arithmetic check. The [initial audit](data/2026-12-16-continuation/multiples-first.err.gz)
  exposed nested JVM branches targeting the same loop header and missing
  SQLite transitions between dependent loops. The [JVM regression](data/2026-12-16-continuation/multiples-jvm-before.log.gz)
  reports the branch at byte 411 on line 11. The reader now follows the
  shared back edge only for the matching loop. SQLite preserves conditional
  evaluation of a second operand, rechecks bounds and keeps variables
  live between loops. The [rerun](data/2026-12-16-continuation/multiples-after.jsonl.gz)
  covers all 123 writers, independent texts and both binary formats for
  each task. Local native checks exercised ten textual profiles and the
  two binaries on each task.
- At `1c5e6df1`, the [line input audit](data/2026-12-16-continuation/audit-input.jsonl.gz)
  reported 80 failing reference translations. The standard-input gate
  had shared the text-file gate. A dedicated capability now admits eleven
  additional profiles. D, Nim and Julia also needed Unicode scalar indexing
  and ordering. The [local input probe](data/2026-12-16-continuation/reads-profiles.log.gz)
  passed in PHP, C++, Java, C# and C# 5, including repeated EOF, empty
  lines, CRLF, bare CR, non-BMP characters, NUL and both input contracts.
- At `c4cb013a`, [Repeat a string](data/2026-12-16-continuation/repeat-2710.jsonl.gz)
  gained a SQLite input and passed its remaining writer check. The same
  loop template describes Python text multiplication and verified SQLite
  repetition. A complete loop match excludes extra effects. Sorted unique
  row keys, an empty starting value, an exact decrement, the append and
  the terminal predicate are all checked. The cumulative cost bound
  includes every intermediate prefix. [Native execution](data/2026-12-16-continuation/repeat-native.log.gz)
  covered the generated and independent queries and the binary inputs.

The last full audit plus the updated repetition row leave 227 missing
independent texts and 79 failed reference translations. File input/output
has 28 failures. Integer comparison and Palindrome detection each have 24. Sum of squares has two and Quarter square multiplication has one.
The [inventory](data/2026-12-16-continuation/inventory-sql.log.gz)
therefore still rejects 1,731 tasks. The distinction between a complete
fixture set and a fully verified task remains essential.

### Hosted runs for the continuation

The [checks-only inventory job](data/2026-12-16-continuation/job-153298412423.log.gz)
on `44546098` failed at lines 230–232 on 1,769 tasks. The
[aggregate job](data/2026-12-16-continuation/job-153344643406.log.gz)
reports that failure at lines 271–272. The [inventory at 5ea05ded](data/2026-12-16-continuation/job-153317773884.log.gz)
failed on 1,760 at lines 228–230. The [Rust tests and parity](https://github.com/link-foundation/universal-translator/actions/runs/49767565356/job/153326779535)
passed on this revision. Later PR runs were superseded while awaiting
runners. Their completed inventory jobs preserve the sequence.

| Revision   | Incomplete contracts | Log and lines                                                             |
| ---------- | -------------------: | ------------------------------------------------------------------------- |
| `f115d1e9` |                1,745 | [49771760088](data/2026-12-16-continuation/ci-49771760088.log.gz) 507–509 |
| `22c540c5` |                1,745 | [49774639775](data/2026-12-16-continuation/ci-49774639775.log.gz) 507–509 |
| `aa53da24` |                1,742 | [49777115076](data/2026-12-16-continuation/ci-49777115076.log.gz) 508–510 |
| `1a476487` |                1,731 | [49779900469](data/2026-12-16-continuation/ci-49779900469.log.gz) 240–242 |
| `1c5e6df1` |                1,731 | [49782534258](data/2026-12-16-continuation/ci-49782534258.log.gz) 507–509 |

## Sequence and diagnosis

The [evidence directory](data/2026-12-16-continuation) contains gzip logs,
the issue, all 29 conversation entries and the four empty endpoint results
for issue comments, required sub-issues, inline comments and reviews. Line
numbers refer to the uncompressed files. Addresses and query credentials
are redacted in CI logs. The
[session manifest](data/2026-12-16-continuation/historical-sessions.json)
identifies all eight linked Gists and the public log by digest and byte
length. The downloads totaled 150,120,464 bytes and include overlapping
sessions. The manifest retains event counts, times and final exit codes.
Worker transcripts and environment dumps stay at the original links in the
[discussion](data/2026-12-16-continuation/issues-58-comments.json).
The [indexer](../../../experiments/issue-57-session/session-evidence.py)
streams each download and can reproduce the manifest.

- December 4–5. The [earlier investigation](README.md#timeline-and-archived-evidence)
  documents the initial inventory and gate. Recovery commit `74b41e20`
  predates the December 8 head. Nine of its 14 files already matched.
  The native runner and grammar test contain later changes. The other
  three are generated parity files. Reapplying that tree would discard
  later work. The current generator checked 4,301 entries and reported
  33 known cross-engine gaps.
- December 8 at 19:23 UTC. The public session log ends with code 137 after
  `d9dc09da`. This alone cannot distinguish an out-of-memory kill from
  another SIGKILL. The two runs after the commit explain the seven failed
  checks. [PR run 48141435493](https://github.com/link-foundation/universal-translator/actions/runs/48141435493)
  reports incomplete inventory at lines 241–243, a Bun machine-array error
  at 7902–7917 and aggregate failure at 11853.
  [Checks run 48141442358](https://github.com/link-foundation/universal-translator/actions/runs/48141442358)
  has inventory failure at 508, the same Bun error at 16305–16320, the Rust
  panic at 31649–31650 and aggregation at 33146. A numeric-array argument
  guard rejected targets whose allocation headers already carry lengths.
  Both implementations now use that convention and keep integer array
  parameter types during lifting. The AArch64 output was exactly
  `9.25\n7\n0\n8\n`. See [hosted Rust and parity](https://github.com/link-foundation/universal-translator/actions/runs/49752197288/job/153266623046).
- December 16 at 08:13 UTC. The next live check detected a new task. A
  package export also needed formatting. Commits `985c6ffb` and `a0fb28b3`
  address those findings. The local live check matched all 1,793 members.
  A hosted Cloudflare challenge remains distinct from missing local fixtures.
- At 08:20 UTC, [run 49752197288](https://github.com/link-foundation/universal-translator/actions/runs/49752197288)
  exposed a Bun data-URL import problem and a native execution selection
  error. The documented [Bun issue 48323](https://github.com/oven-sh/bun/issues/48323)
  covers the parser behavior. A base64 URL preserves the module in Bun
  and Node. The Arabic profile passed to a native runner in job
  153273273038 at lines 2275–2283 belongs in controlled-language replay.
  The shared focused selector retains Swift 1 whenever its compiler is
  installed. The full verifier always requires it.
- Repeated native installers exhausted 420 seconds in jobs 153266623007,
  153273273004, 153273273194 and 153273272989. Those jobs repeatedly
  downloaded the same packages. A warm cache now restores files only
  after checking their names and SHA-256 against fresh signed package
  indexes. Job 153273273171 lines 344–351 completed five groups of 71
  profiles in 1,085 seconds before hitting 1,200 seconds. Distribute the
  nine tasks across three jobs. Separate the seven terminal audits from
  their native tool setup. The original budgets still apply.
- At 08:36 UTC, [run 49755006578](https://github.com/link-foundation/universal-translator/actions/runs/49755006578)
  lines 230, 2958 and 4863 recorded missing contracts and fixture
  formatting. Commit `3af88bf2` restores formatting.
  [Security](https://github.com/link-foundation/universal-translator/actions/runs/49754998885)
  passed after pinning a reachable Rust toolchain action commit.
- At 08:55 UTC, [the checks-only run](https://github.com/link-foundation/universal-translator/actions/runs/49758143998)
  started on `890b0559`. The inventory failed at line 230. Clippy flagged
  octal decoding in the Rust SQL parser at line 30101. Commit `619f5e2d`
  uses fixed-size chunks for the four-byte escapes. The
  [PR run](https://github.com/link-foundation/universal-translator/actions/runs/49758156306)
  failed inventory and aggregation at lines 510 and 11977.
- At 09:15 UTC, [Rust and parity](https://github.com/link-foundation/universal-translator/actions/runs/49761836548/job/153301493247)
  passed on `44546098`. The [PR run](https://github.com/link-foundation/universal-translator/actions/runs/49761850609)
  recorded the incomplete inventory at lines 241–243 and aggregation
  at 11988. The 20 Swift 1 examples include the 16 earlier programs and
  four new ones. Compiler identity remains a precondition for replay.
- At 09:32 UTC, `2f80bcde` added the integer searches. A Java compiler
  threaded a final conditional directly back to the loop guard. The class
  reader used to reject its backward edge. Validate the matching loop
  header, body and backedge before lifting this branch. Other stack
  readers assumed a jump after each single-arm conditional. They now
  accept a complete store or print before the join. Regression tests
  reject a misaligned branch and an incomplete stack operation.
- At 09:46 UTC, `5ea05ded` refreshed parity for 4,304 entries with 33
  known gaps. All nine new references initially failed SQLite. The earlier
  recurrence model could not retain each intermediate store or nested
  branch. Ordered recursive rows now carry a program counter, output and
  bindings. The reader reconstructs the control flow and checks every
  successor by recompiling the recovered tree. Bounded evaluation rejects
  unsafe arithmetic and unproven termination. Four searches additionally
  required one locally bound helper call. Reset parameters on each call,
  leave the helper loop at a return and guard the remaining body. The
  [focused tests](data/2026-12-16-continuation/flow-tests.log.gz) include
  capture, recursion, changed branch targets and a zero divisor.

## Automated extraction and verification

The wiki categories define membership. The external
[RosettaCodeData mirror](https://github.com/acmeism/RosettaCodeData)
is useful for discovery but does not guarantee every revision. The cache
checks page, revision and SHA-1 before use. The
[published-example report](data/2026-12-16-continuation/published-machine.jsonl.gz)
records a row for every revision, including pages without a suitable pair.
It stores hashes of code blocks instead of republishing the wiki corpus.
The extractor pairs only adjacent labeled output. It includes typed assembly,
SQL, LLVM and WebAssembly sections and leaves ambiguous x86 syntax unclassified.

At `c4b492da`, 1,643 pages yielded 17,439 pairs. Of these, 133 exceeded
size limits, 16,614 failed strict translation, 127 failed equivalence,
515 could not be observed with the bounded portable interpreter, 22 differed
in output and 10 differed by a final newline. Only 18 matched exactly.
Of these, three preserved output through all 123 textual targets in the
JavaScript engine. The interpreter runs the existing lowering with bounded
memory and operation counts and no host calls. The scanner never executes
downloaded code natively. One published example cannot cover the full task.

Among reviewed sources, the Indonesian reverse dictionary could map both
`digit` and `digits` to one name. Quoting the ambiguous component in
both writers restores injectivity for that pair. MATLAB used parentheses
for both calls and subscripts. Both parsers now resolve the local inferred
array parameter before assigning a meaning to its index. The terminal
suite exposed 18 SQL and JVM failures. SQLite shell octal escapes preserve
control bytes, and the class readers now accept bell and escape in validated
strings. Both ECMAScript readers decode two-digit hex escapes.

The [Swift language history](https://github.com/swiftlang/swift/blob/swift-2.2-RELEASE/CHANGELOG.md#L872-L889)
distinguishes early free-function parameters from modern labels. The
[Swift 2.2 release announcement](https://github.com/swiftlang/swift-org-website/blob/main/_posts/2016-03-21-swift-2.2-released.md)
dates the first official open-source release. A current Linux compiler
does not exercise the 1.x runtime. Sixteen sources passed JavaScript
read-back, including early array constructors and free functions. The
adapter requires a `swiftc-1` reporting version 1.x. A compatible runtime
is unavailable here and in the current Ubuntu setup.

## Acceptance and reproduction

The [checklist](../../../experiments/issue-57-session/PLAN.md) tracks R1–R12.
R1, R6, R7 and R9 use the catalogs, fixture and native checks above. R2
and R8 require green CI and an unmerged draft until all checks pass. R3
and R4 use the archived failure reports, opt-in diagnostics and
[upstream cases](bulk-grammar-conversion.md). R5 and R10 have
[grammar replay with CST provenance](grammar-roundtrip.md) and 47 pinned
grammar sources. Twenty-five conversions are incomplete. Of 1,286 grammar readings, 582 passed the syntactic replay and 704 were rejected. There were 482 programs with confirmed byte recovery and recursive equivalence, including 100 with two successful readings. Even complete
syntactic conversions still need semantic verification. R11 and R12 use
[shared ontology and meta-language data](self-translation.md). The
[whole-project audit](data/2026-12-16-continuation/project-sql.jsonl.gz)
round-trips one module pair. It reports 209 JavaScript and 207 Rust files
blocked while reading and lists 13 declarations separately. Imports, scope,
types, host operations and module visibility must be recovered before full
self-translation can be verified. No additional upstream failure has been
isolated from those local gaps.

Run the following at the repository root. The full audit, inventory and
self-translation commands return nonzero while these requirements are open.
Use a Rust translator built from the same commit in place of the audit's
`-` argument for cross-engine verification.

```sh
node scripts/rosetta-catalog.mjs check
node experiments/issue-57-session/cache-pinned-revisions.mjs
(ulimit -s 4096; node --max-old-space-size=192 --stack-size=896 experiments/issue-57-session/published-examples.mjs)
bun test js/tests/real-numbers.test.js js/tests/machine-dialects.test.js js/tests/rosetta-published.test.js
bun test js/tests/language-versions.test.js js/tests/swift-one.test.js js/tests/self-translation*.test.js
bun experiments/issue-57-session/swift-1.mjs --check
bun test js/tests/rosetta-integer-search.test.js js/tests/sqlite-flow.test.js js/tests/equivalence.test.js
node experiments/issue-57-session/build-post-test.mjs --check
node experiments/issue-57-session/build-list-programs.mjs --check
node experiments/issue-57-session/build-digit-sums.mjs --check
bun test js/tests/standard-input.test.js js/tests/text-operations.test.js js/tests/for-each.test.js
bun experiments/issue-57-session/standard-input.mjs - php,cpp,java,csharp,csharp@5
bun scripts/check-rosetta.mjs probe 2710 sql
node experiments/issue-57-session/build-integer-search.mjs --check
bun scripts/check-rosetta.mjs probe 13490 javascript,python,c,ruby,sql,wat,arm64
ROSETTA_VERBOSE=1 bun experiments/issue-57-session/audit-contracts.mjs -
node --max-old-space-size=192 experiments/issue-57-session/audit-self-translation.mjs
node scripts/build-parity-inventory.mjs --check
bun scripts/check-rosetta.mjs inventory
bun scripts/check-rosetta.mjs verify target/debug/universal-translator
```

## December 16 follow-up from 11:17 to 12:59 UTC

The [inventory](data/2026-12-16-continuation/byte-status.log.gz) after the
SQLite lookup changes rejects 1,728 of 1,793 tasks. Of the 68 existing
contracts, 65 have all fixture fields. In the [JavaScript audit](data/2026-12-16-continuation/audit-byte.jsonl.gz)
started on `3dffd5b2`, every supplied independent text and binary passed
recursive comparison and execution of recovered JavaScript. The
[diagnostics](data/2026-12-16-continuation/audit-byte.err.gz) distinguish
unsupported operations from missing examples. The last row, Quarter square
multiplication, was also checked separately after editing the Ada and
GameMaker examples. The full native and Rust matrix remains open.

| Contract             | Missing independent texts | Failed JavaScript reference round trips |
| -------------------- | ------------------------: | --------------------------------------: |
| File input/output    |                        22 |                                      22 |
| Integer comparison   |                        46 |                                      24 |
| Palindrome detection |                        47 |                                      24 |
| Other 65 contracts   |                         0 |                                       0 |
| Total                |                       115 |                                      70 |

### Changes and reproduction

- `60b82582` adds the remaining 48 independent Repeat a string inputs.
  WAT host aliases need their field and function type, and consecutive
  Rocq bindings for the same text must preserve their order. The
  [reference and independent audit](data/2026-12-16-continuation/repeats-after.jsonl.gz)
  passed. See the [native machine checks](data/2026-12-16-continuation/repeats-machine-after.log.gz)
  and the [Objective-C rerun with clang](data/2026-12-16-continuation/repeats-objc-clang.log.gz).
- `de878e66` completes Sum of squares. A verified reduction over closed
  vectors of bounded binary fractions gives exact additions and products
  in either traversal order. The proof checks the full typed function,
  input sizes, representability and absence of additional effects. SQLite
  orders recursive rows by input key. Bash runs an ordered awk fold.
  The [reader checks](data/2026-12-16-continuation/reduction-780-after.jsonl.gz)
  and [native Bash and SQLite](data/2026-12-16-continuation/reduction-native.log.gz)
  passed. Native GameMaker output exposed a separate printing error below.
- `099f9d23` completes Quarter square multiplication. The reference checks
  all 65,536 ordered byte pairs. The independent programs compute the
  table from alternating increments. Java and WebAssembly supply separate
  binaries. The [wraparound regression](data/2026-12-16-continuation/quarter-wrap-before.log.gz)
  required a typed signed low word for `i32.wrap_i64`. Native execution
  exposed moved Rust vectors, scalar Bash arguments and a Fortran intrinsic
  name collision. The [updated checks](data/2026-12-16-continuation/quarter-call-suite.log.gz)
  exercise repeated calls. SQLite checks the two seeds, recurrence,
  index bounds and both random draws before selecting a recursive table.
  Materializing draws preserves order and evaluation count. The
  [native SQL probe](data/2026-12-16-continuation/quarter-sql-native.log.gz)
  compares both queries and binaries with replayed draws.
- `ade17f6d` checks the Cargo package against static includes in Rust tests.
  It found [78 missing files](data/2026-12-16-continuation/quarter-package-before.log.gz).
  All [195 inputs](data/2026-12-16-continuation/quarter-package-after.log.gz)
  were present after updating the package list.
- `7c3990d2` and `0f938f14` preserve mutable byte arrays on all six remaining
  native and managed machine targets. LLVM checks the declaration, operand
  types, return type and use of the effectful result. The host checks all
  bytes before opening the destination. Java 1.4 and the six machine inputs
  use a nested write of the read result. The [local probes](data/2026-12-16-continuation/machine-byte-probe.log.gz)
  passed ARM64, LLVM, CIL and JVM. Both x86 sources assembled locally.
  Native x86 and Java 1.4 execution require their hosted runtimes.

### Hosted failures and fixes

- [Job 153362588796](data/2026-12-16-continuation/job-153362588796.log.gz),
  lines 392–396, exceeded 1,200 seconds after completing two sets of
  71 controlled profiles. Generating and checking the same translation
  in separate Rust processes doubled CLI launches. `85fe0b66` adds
  `translate --check-equivalence` to both CLIs and returns the checked
  translation only after verification. [The hosted rerun](https://github.com/link-foundation/universal-translator/actions/runs/49794953459/job/153420313281)
  passed without changing the budget.
- [Job 153379327404](data/2026-12-16-continuation/job-153379327404.log.gz),
  lines 668–682, reported missing generated examples after the standard
  input expansion. `8f6af1b2` generated the files. [Job 153387589200](data/2026-12-16-continuation/job-153387589200.log.gz)
  then found a stale parity shard at line 723. Regeneration fixed it.
  The [Rust tests and parity](https://github.com/link-foundation/universal-translator/actions/runs/49794953459/job/153413030093)
  passed on `75505b94`.
- On `75505b94`, the [inventory](data/2026-12-16-continuation/job-153411892934.log.gz)
  reported 1,729 incomplete contracts at line 233. Membership passed at
  line 246. The [aggregate](data/2026-12-16-continuation/job-153436573337.log.gz)
  failed on inventory and native comparisons at lines 270–271.
  [Post-test lines 2069–2071](data/2026-12-16-continuation/job-153420313122.log.gz)
  show Ada rejecting an unused integer formatter in a text-only program.
  `5c072fe9` removes it. [File I/O lines 1256–1263 and 1274–1281](data/2026-12-16-continuation/job-153420313343.log.gz)
  show that the Java 1.4 runner dropped `CommonLibrary.java` from the
  compiler arguments. `0f938f14` forwards the selected library sources.
- [Sum of squares lines 2075–2090](data/2026-12-16-continuation/job-153420313413.log.gz)
  show OpenGML printing 17.82 for 17.828125. The
  [pinned string conversion](https://github.com/maiple/opengml/blob/8c128dcccb03beadfa0e5a11230adb2fd301594b/src/interpreter/library/fn_string.cpp#L119-L148)
  takes only two fractional digits. `3dffd5b2` uses the project's
  decimal midpoint algorithm for binary64 with explicit digits.
  [Focused checks](data/2026-12-16-continuation/gml-real-suite2.log.gz)
  include subnormal and maximum finite values.
- [Quarter square multiplication lines 2080–2123](data/2026-12-16-continuation/job-153420313256.log.gz)
  show OpenGML parser error P0105 for modern interpolated strings, and Ada
  rejecting the reserved word `delta`. `5ca602c9` writes string joins and
  keeps the reader for both spellings. The independent Ada program uses
  `increment`. The [new audit](data/2026-12-16-continuation/quarter-reserved.jsonl.gz)
  and [256 focused tests](data/2026-12-16-continuation/gml-template-suite.log.gz)
  passed. [Run 49801447435](data/2026-12-16-continuation/ci-49801447435.log.gz)
  reports 1,728 incomplete tasks at line 241 and ESLint complexity 17 at
  line 861. `8564e4b5` separates the list header from loop rendering.
  [The new checks-only run](https://github.com/link-foundation/universal-translator/actions/runs/49802174911)
  must verify the compiler and native changes.

The [439-file self-translation audit](data/2026-12-16-continuation/project-byte.jsonl.gz)
records one successful module in each direction, 213 JavaScript and 211
Rust source-reader failures, and 13 TypeScript declarations. The increase
in unsupported modules reflects the new readers and writers. The grammar
and self-translation requirements remain open.

```sh
node experiments/issue-57-session/build-repetitions.mjs --check
node experiments/issue-57-session/build-sum-of-squares.mjs --check
node experiments/issue-57-session/build-quarter-square.mjs --check
node experiments/issue-57-session/build-byte-copies.mjs --check
node experiments/issue-57-session/check-cargo-fixtures.mjs
bun test js/tests/real-numbers.test.js js/tests/ontology.test.js js/tests/quarter-square.test.js
bun scripts/check-rosetta.mjs probe 16 arm64,llvm,cil,jvm
bun scripts/check-rosetta.mjs probe 22873 sql
```

## Input programs and divisibility searches, 13:00 to 14:35 UTC

The [78-task audit at bf398137](data/2026-12-16-continuation/audit-div.jsonl.gz)
found 75 complete fixture sets, three partial ones and 1,715 tasks without
a contract. The three partial sets have 35 missing independent texts and
[35 failed reference round trips](data/2026-12-16-continuation/audit-div.err.gz).
Every supplied independent source and binary passed its JavaScript
translation, recursive meaning and recovered behavior checks. This audit
does not run every output natively or use the Rust translator. R1, R6 and
R9 require both. The [443-file project audit](data/2026-12-16-continuation/project-div.jsonl.gz)
found two static modules that round-trip, 215 JavaScript and 213 Rust
source failures and 13 declaration files.

### Hosted verification and resource use

- At `8564e4b5` the [Bun job, lines 310–317](data/2026-12-16-continuation/job-153437403203.log.gz)
  flagged Node invocations in two Bun workflow scripts. `7f93c722` runs
  the same checks with Bun. The [native file job, lines 4151–4153](data/2026-12-16-continuation/job-153437403362.log.gz)
  ran out of its 300 seconds while translating independent JVM byte inputs.
  The [binary group](data/2026-12-16-continuation/job-153448918849.log.gz)
  took 1,173 seconds of 1,200. The same run verified the repaired
  [quarter-square](data/2026-12-16-continuation/job-153448918538.log.gz)
  and [sum-of-squares](data/2026-12-16-continuation/job-153448918570.log.gz)
  programs in both engines.
- [The regression at line 11](data/2026-12-16-continuation/batch-before.log.gz)
  records two compiler starts for identical inputs. `efb55bdc` and
  `3ff9cadf` reuse compiled artifacts across ordinary input cases within
  one observation. They start a fresh process in an isolated directory
  each time. Random replay remains separate. [The test](data/2026-12-16-continuation/batch-after.log.gz)
  also checks arguments, standard error and written files. Split the
  probes by toolchain and source format. In [run 49811924932](data/2026-12-16-continuation/ci-49811924932.log.gz)
  lines 27523, 27593 and 27763 show the groups finishing in 82, 197 and
  28 seconds with the same 300-second limits.
- On `7782d3bb` the same log at lines 23565–23566 shows a Rust rejection of
  Python 2 standard input. The ontological support group still appended
  two editions unconditionally. `67e2ed2d` computes missing capabilities by
  edition. [Rust tests and parity](https://github.com/link-foundation/universal-translator/actions/runs/49817357209/job/153490733930)
  passed on `e23784f2`.
- [ShellCheck line 423](data/2026-12-16-continuation/ci-49813119929.log.gz)
  identified a masked exit code in the ES5 test launcher. `12cfb72c`
  separates assignment from export. [The web build, lines 480–488](data/2026-12-16-continuation/ci-49813119907.log.gz)
  reported a minified formal chunk over the 500 kB limit. `b50f83c0`
  separates the parser and emitter from shared lexer dependencies. The
  [rebuilt chunks at lines 275–278](data/2026-12-16-continuation/job-153485661914.log.gz)
  measure 195.71 and 319.64 kB. [The regular workflow](data/2026-12-16-continuation/ci-49816016801.log.gz)
  still failed the inventory requirement at lines 507 and 12323.

### Behavior and reproducible failures

- Add line and byte bindings for eight profiles in `24ad4fc9` and `9f96eb02`.
  [Five native targets](data/2026-12-16-continuation/reads8-batch.log.gz)
  checked CRLF, bare CR, NUL and repeated EOF. `29514d76` adds independent
  comparisons by right-to-left place value and palindrome detection by
  counting mismatches. [Integer comparison](data/2026-12-16-continuation/inputs-batch-469.log.gz)
  and [palindrome detection](data/2026-12-16-continuation/inputs-batch-1541.log.gz)
  passed native machine and binary probes. Java, C++, C# and Kotlin
  [returned less at lines 13, 19, 25 and 31](data/2026-12-16-continuation/wide-before.log.gz)
  when comparing 2147483648 with 2147483647. The digit accumulator
  overflowed before comparison. `3a3a5d19` widens its result and consumers
  without changing index types. [Fourteen targets and both binary inputs](data/2026-12-16-continuation/wide-binaries.log.gz)
  passed all eight cases.
- `7782d3bb` uses UTF-32 scalar boundaries for Python 2 text and decodes
  input as UTF-8. [Python 2.7](data/2026-12-16-continuation/py27-native.log.gz)
  ran the examples including supplementary and combining characters.
  `8abe723d` adds an ES5 CommonJS binding. [Node 0.10.48](data/2026-12-16-continuation/es5-stream.log.gz)
  ran under QEMU on ARM64. `45124b95` adds byte streams and scalar
  operations in Lean and Rocq. [The native probe](data/2026-12-16-continuation/prover-extended.log.gz)
  verifies ordered reads and writes from both independent binary formats.
- The [first ten-task pass](data/2026-12-16-continuation/div-all.jsonl.gz)
  exposed three SQL failures and 21 failed JavaScript readings of Coprimes.
  A helper inside a guarded search [failed to specialize](data/2026-12-16-continuation/div-sql-before.log.gz).
  `de4d2572` keeps the helper inside the guard and refuses unsafe movement
  past a short circuit. JavaScript block scope hid an implicit local
  [at line 19](data/2026-12-16-continuation/div-scope-before.log.gz).
  `b17314da` preserves function scope only for implicit locals needed
  outside the assigning branch. [All 165 focused tests passed](data/2026-12-16-continuation/div-scope-after.log.gz).
- The [second semantic pass](data/2026-12-16-continuation/div-recheck.jsonl.gz)
  did not expose a JVM verifier failure. Native Java [rejected register
  pair 3/4 at lines 16–18](data/2026-12-16-continuation/div-native-13596.log.gz).
  Independent guards exhausted all input pairs, but a control-flow path
  could bypass all stores. `db8d2289` rejects a reachable uninitialized load
  in both Jasmin readers. `bf398137` initializes the two affected slots.
  [All 215 focused tests](data/2026-12-16-continuation/div-jvm-after.log.gz)
  and [the native Coprimes rerun](data/2026-12-16-continuation/div-native-coprimes.log.gz)
  passed. The ten new contracts use 123 profiles and both binary formats.

```sh
bun experiments/issue-57-session/build-input-programs.mjs --check
bun experiments/issue-57-session/build-integer-search.mjs --check 13596
bun scripts/check-rosetta.mjs probe 13596 javascript,python,c,ruby,wat,arm64,llvm,jvm,cil,sql
bun test js/tests/machine-dialects.test.js js/tests/rosetta-integer-search.test.js
bun test js/tests/sqlite-flow.test.js js/tests/equivalence.test.js
bun test js/tests/standard-input.test.js js/tests/rosetta-conformance.test.js
ROSETTA_VERBOSE=1 bun experiments/issue-57-session/audit-contracts.mjs -
```

### Lua grammar automation

At `9a3f6f4f` the [catalog conversion](data/2026-12-16-continuation/grammar-catalog-lua.json.gz)
produced 23 conversions, 24 incomplete sources and zero failed downloads.
The importer replaces all six long-bracket scanner tokens in the pinned
Lua grammar. [The original executable](data/2026-12-16-continuation/lua-before.log.gz)
could not read `return [[abc]]`. The pinned C scanner also wraps its
one-byte delimiter counter. [The scanner test](data/2026-12-16-continuation/lua-scanner.log.gz)
accepts a mismatched closer with 256 equals signs in the opener.
[Lua 5.4.4](data/2026-12-16-continuation/lua-reference.log.gz) rejects it.
[Upstream PR 83](https://github.com/tree-sitter-grammars/tree-sitter-lua/pull/83)
already proposes widening the counter and serialization. Our Links rule
records the width of the actual opener and accepts the first matching end.
The [14-sample check](data/2026-12-16-continuation/lua-bun-native.log.gz)
compares accepted and rejected examples to the native compiler and
reconstructs the exact bytes. [71 tests](data/2026-12-16-continuation/lua-tests.log.gz)
passed including checks on the UTF-8 byte ranges of string contents.
The upstream scanner probe uses the pinned
[tree-sitter-lua source](https://github.com/tree-sitter-grammars/tree-sitter-lua/tree/10fe0054734eec83049514ea2e718b2a56acd0c9)
and returns nonzero on the original defect.

```sh
cc -std=c11 -Ipath/to/tree-sitter-lua/src experiments/issue-57-session/lua-brackets.c -o /tmp/lua-brackets
/tmp/lua-brackets
LUA=lua5.4 bun experiments/issue-57-session/lua-brackets.mjs
bun test js/tests/grammar-catalog.test.js js/tests/grammar-roundtrip.test.js
```

## 14:40–15:08 UTC, grammar replay and prime searches

[Run 49817357209](https://github.com/link-foundation/universal-translator/actions/runs/49817357209)
finished with 49 passing jobs including Rust, both file I/O jobs and
the two input problems. The [inventory](data/2026-12-16-continuation/job-153490119337.log.gz)
at line 228 counted 1,728 incomplete tasks. The
[aggregate](data/2026-12-16-continuation/job-153522020999.log.gz) at line
274 lists only the inventory. [Run 49822474017](data/2026-12-16-continuation/ci-49822474017.log.gz)
at lines 241 and 12364 and [run 49825794328](data/2026-12-16-continuation/ci-49825794328.log.gz)
at lines 508 and 12392 subsequently recorded 1,718.

At `c12f4ec9` the Dart converter replaced seven external scanner tokens
with Links rules. The [first failing string](data/2026-12-16-continuation/dart-before.log.gz)
led to separate handling of raw, interpolated and multiline delimiters
and nested comments. [72 focused tests](data/2026-12-16-continuation/dart-tests.log.gz)
passed. The Dart compiler check uses 19 cases on the hosted runner.
At `492d23d3` the GNU dialects of the common assembly grammar learned
directives, addresses, immediate operands, relocations and line endings.
Initial readings failed at `.type`. A further replay exposed negative
literal loads and scaled addresses with an omitted base. All 17 positive
and negative examples agreed with [Clang](data/2026-12-16-continuation/asm-clang.log.gz)
on both architectures. Committing to the chosen instruction only after
a complete line reduced excess backtracking. The
[catalog](data/2026-12-16-continuation/grammar-catalog-asm.json.gz)
has 24 converted and 23 incomplete sources. See the [combined replay](grammar-roundtrip.md#replay-across-88-tasks-on-december-16).

At `87656a73` ten more tasks have references, separately authored algorithms
and independent expected observations. The [first audit](data/2026-12-16-continuation/pairs-first.jsonl.gz)
exposed keyword collisions, predicate recovery and three SQLite transition
budget failures. The lexer now distinguishes sigiled PHP and Perl variables
from keywords. A numeric predicate can be recovered as boolean only with
literal 0 or 1 results, no fallthrough and exclusively zero-tested uses.
The [new diagnostic](data/2026-12-16-continuation/pairs-trace.log.gz)
showed excess work in both prime triplet searches and repeated tests of
concatenated primes. Rejecting invalid prefixes first and skipping impossible
even suffixes preserved the published results within the same bound.
[All ten](data/2026-12-16-continuation/pairs-all.jsonl.gz) passed JavaScript
across the 123 profiles and both binary formats. Local native runs checked
JavaScript, Python, C, Ruby, WAT, ARM64, LLVM, JVM, CIL, SQL and both
binaries per task. The [inventory](data/2026-12-16-continuation/job-153529218662.log.gz)
at line 240 still reports 1,708 incomplete tasks including three partial
sets. The [project audit](data/2026-12-16-continuation/project-pairs.jsonl.gz)
still rejects 428 source files.

```sh
bun experiments/issue-57-session/dart-strings.mjs
bun experiments/issue-57-session/gnu-assembly.mjs
bun test js/tests/grammar-catalog.test.js js/tests/identifiers.test.js js/tests/equivalence.test.js
ROSETTA_VERBOSE=1 bun experiments/issue-57-session/trace-sqlite-flow.mjs 13587 13622 13751
bun experiments/issue-57-session/audit-contracts.mjs - 13502 13570 13586 13587 13591 13622 13693 13751 13780 13782
```

### Five more native stream implementations

Fortran and Pascal had no standard-input or byte-file bindings.
[The initial tests](data/2026-12-16-continuation/fp-before.log.gz) at lines
32, 47 and 70 reproduced both omissions. Fortran formatted records lose
information about the final terminator and a default Pascal short string
cannot store a 400-byte UTF-8 line. Both libraries now read bytes and drop
only the CR immediately preceding LF. The implementation uses explicitly
sized UTF-8 data and compares the actual bytes to avoid blank padding.
The long-line, CRLF, embedded zero, EOF and file probes passed with
[gfortran](data/2026-12-16-continuation/fp-full2-fortran.log.gz) and
[Free Pascal](data/2026-12-16-continuation/fp-full2-pascal.log.gz).
The three-task audit at `5215770b` recorded 29 missing sources.

The C and Objective-C tests exposed three independent problems.

- A pointer returned by a file read has no recoverable array bound.
  Keep a length alongside each allocation, preserve it across aliases
  and validate every byte before opening a file for writing. The native
  [C](data/2026-12-16-continuation/cbytes-native5-c.log.gz) and
  [Objective-C](data/2026-12-16-continuation/cbytes-native5-objc.log.gz)
  probes exercise empty, mutated and literal buffers.
- [GCC rejected the translated WebAssembly copy](data/2026-12-16-continuation/cbytes-native2-c.log.gz)
  at line 11 with `-Werror=unused-but-set-variable`. A declared mutable
  global caused storage to appear even when no instruction accessed it.
  The two binary readers now introduce shared state on first access.
  The [regression](data/2026-12-16-continuation/cbytes-wasm-before.log.gz)
  at line 14 now passes.
- [Lines 15, 30 and 66](data/2026-12-16-continuation/clines-before.log.gz)
  show the missing reader and JavaScript UTF-16 length operation. A C
  string terminator would silently truncate valid input at an embedded
  zero. Reserve a byte outside valid UTF-8 for this scalar internally,
  restore zero for output and use its original value in comparisons.
  [Native stream checks](data/2026-12-16-continuation/clines3-native.log.gz)
  compare a zero against both an absent character and nonzero characters.
  At `36ec80a7` the same audit recorded 23 missing sources.

[Ada had both gaps](data/2026-12-16-continuation/ada-before.log.gz) at
lines 11 and 28. GNAT also rejected an [unused use clause](data/2026-12-16-continuation/ada1-input.log.gz)
at line 2. A fully qualified parameterless read only needs a `with` clause.
The independent WebAssembly byte probe [failed at line 16](data/2026-12-16-continuation/ada1-ada.log.gz)
when Ada.Text_IO added a newline to the final integer `0`. Use the
GNAT.IO integer overload for unterminated literals in its signed range.
The [byte checks](data/2026-12-16-continuation/ada2-ada.log.gz),
[comparison](data/2026-12-16-continuation/ada3-469.log.gz) and
[palindrome](data/2026-12-16-continuation/ada3-1541.log.gz) then passed
with GNAT 13. The [focused suite](data/2026-12-16-continuation/ada4-tests.log.gz)
passed 213 checks. The [audit at 6d650a11](data/2026-12-16-continuation/ada4-audit.jsonl.gz)
reports six missing profiles for file I/O and seven for each line task.
The same 20 reference round trips fail. All supplied independent inputs
and both binary formats passed the JavaScript checks for these three pages.

```sh
bun test js/tests/io.test.js js/tests/standard-input.test.js js/tests/wasm-binary.test.js
bun experiments/issue-57-session/standard-input.mjs - fortran,pascal,c,objc,ada
ROSETTA_FILE_IO_TARGET=ada bun experiments/issue-57-session/verify-file-input-output.mjs -
bun experiments/issue-57-session/audit-contracts.mjs - 16 469 1541
```

The hosted [checks on 492d23d3](https://github.com/link-foundation/universal-translator/actions/runs/49826581378)
finished at 15:34 UTC. Fifty jobs passed. The [inventory](data/2026-12-16-continuation/job-153523128702.log.gz)
at line 229 still lacked 1,718 complete contracts at that revision.
The [aggregate](data/2026-12-16-continuation/job-153550804458.log.gz)
at line 272 identified only that job. The [superseded run](data/2026-12-16-continuation/ci-49830194313.log.gz)
reported 1,708 incomplete contracts at line 508 before cancellation.
The same gate failed on [5215770b](data/2026-12-16-continuation/ci-49832363815.log.gz)
at lines 507 and 12420 and [b8b5aca3](data/2026-12-16-continuation/ci-49836062782.log.gz)
at lines 508 and 12424. The 1,705 absent and three partial contracts
still preclude readiness.

## 15:40–16:30 UTC · Native toolchains, R and Bash

The [checks on b8b5aca3](https://github.com/link-foundation/universal-translator/actions/runs/49835588291)
finished at 16:22 UTC. The [combined log](data/2026-12-16-continuation/ci-49835588291.log.gz)
contains 47 passing jobs including Rust, six failures and eleven skips.
Lines 6238, 12320 and 13221 record the Python package failure, 66011 the
Objective-C error, 92771 the inventory failure and 271 the aggregate failure.
The regular runs on [6d650a11](data/2026-12-16-continuation/ci-49839313550.log.gz)
(lines 507 and 11613), [0bd64b52](data/2026-12-16-continuation/ci-49840699551.log.gz)
(240 and 12426), [64e9f7e6](data/2026-12-16-continuation/ci-49844252377.log.gz)
(508 and 12438) and [ecad9d24](data/2026-12-16-continuation/ci-49845786284.log.gz)
(241 and 12436) all found the same inventory gap.

- The [Objpak log](data/2026-12-16-continuation/job-153555658818.log.gz)
  at lines 4822–4824 reproduces a syntax error on `struct` in the shared
  header when compiling `command-line-arguments.js` for Objective-C.
  The portable compiler requires declarations before statements. Moving
  declarations to block entry restored the argument example
  ([before](data/2026-12-16-continuation/poc-before.log.gz),
  [after](data/2026-12-16-continuation/poc-after.log.gz)).
  Run `bash experiments/build-objpak.sh` then
  `bun examples/objpak/verify-native.mjs` to exercise the shared header,
  including binary data and embedded NUL. Both bundled configuration
  scripts predate AArch64. Passing the full GNU build tuple and lib64
  directory let both pinned releases build unmodified on Linux ARM64.
  [Upstream report and reproducer](https://github.com/fkhannouf/objc/issues/1).
- Native setup tried to upgrade an installed Python 3.12. The Ubuntu
  mirror returned HTTP 404 for version `3.12.3-1ubuntu0.19` in
  [arithmetic](data/2026-12-16-continuation/job-153564550197.log.gz)
  lines 845–853, [binaries](data/2026-12-16-continuation/job-153564550421.log.gz)
  lines 843–851 and [comparison](data/2026-12-16-continuation/job-153564550781.log.gz)
  lines 851–859. Both setup paths install Python 3.12 when absent and
  retain the executable version check. See `workflow-reliability.test.js`
  and [the focused tests](data/2026-12-16-continuation/apt-python-tests.log.gz).
- R previously lacked input lines. Binary reads now preserve zero bytes.
  R strings cannot contain NUL, so the common library retains those lines
  as raw vectors and writes them through a fixed `cat` pipe on Unix.
  The [native comparison](data/2026-12-16-continuation/rlines-native.log.gz)
  also exposed overflow when comparing 2147483648 with 2147483647.
  Both writers now use numeric seeds for decimal accumulators. The
  [R audit](data/2026-12-16-continuation/rlines2-audit.jsonl.gz) leaves
  18 missing texts across the three partial contracts.
- Bash uses separate return variables for scalar text and byte arrays,
  reads decimal octets with `od`, validates writes before opening the file
  and restores embedded NUL on output. The readers distinguish a quoted
  array count from literal text. Run `bun experiments/issue-57-session/standard-input.mjs - bash`
  and `ROSETTA_FILE_IO_TARGET=bash bun experiments/issue-57-session/verify-file-input-output.mjs -`.
  The [stream tests](data/2026-12-16-continuation/basht6-stream.log.gz)
  and [file tests](data/2026-12-16-continuation/basht5-native.log.gz)
  include Unicode, CRLF, repeated EOF, all 256 bytes and both binaries.
  The [three-task audit](data/2026-12-16-continuation/basht5-audit.jsonl.gz)
  still lacks 15 independent inputs and the same 15 reference translations
  across MATLAB, Zig, GML, SQL and Swift 1.

## 16:30–18:39 UTC · Restoring native runs and the final three partial sets

The counts below refer to fixture completeness. Each task also needs the
two engines to agree on the recursive ontology and produce the specified
observations when executed independently in every profile.

### Hosted failures and recovery

- The run on `98c365d6` ([49847193487](https://github.com/link-foundation/universal-translator/actions/runs/49847193487))
  flagged an extra blank line in this document at lines 2356–2358 of the
  combined log. After formatting, [49848921271](data/2026-12-16-continuation/ci-49848921271.log.gz)
  on `e456884e` failed only the inventory and aggregate (241 and 12442).
- In [49845760811](https://github.com/link-foundation/universal-translator/actions/runs/49845760811),
  ten jobs failed. [The setup log](data/2026-12-16-continuation/job-153592167124.log.gz)
  records the new cache key at 343, a 469 MB package download at 517
  and slow compiler packages at 619–621. An installer change invalidated
  the key even though a 483,657,714-byte cache existed for the same
  distribution and architecture. The same 420-second limit stopped jobs
  153599557302 (924), 153599557458 (994), 153599557468 (913),
  153599557555 (1016) and 153599557570 (994). Two mirrors were out of
  sync with the signed indexes ([security](data/2026-12-16-continuation/job-153599557413.log.gz)
  line 687 and [updates](data/2026-12-16-continuation/job-153599557324.log.gz)
  line 686). The remaining failures were the inventory and its aggregate
  (153591198699 line 228 and 153617863466 line 270).
- Reuse the matching platform cache prefix, check packages against the
  current signed hashes and retry the same suites through the other mirror
  when any index fails. Run `bun test js/tests/native-setup-scripts.test.js`
  for the simulated mirror failure. The [checks run on e456884e](https://github.com/link-foundation/universal-translator/actions/runs/49856866263)
  completed at 17:59 with 55 successes, seven skips and two failures.
  The [inventory](data/2026-12-16-continuation/job-153630833316.log.gz)
  line 241 and [aggregate](data/2026-12-16-continuation/job-153663322533.log.gz)
  line 292 still report the contract gap. All installation jobs passed
  under the same time limit.
- At 17:16 the [session launcher](https://github.com/link-foundation/universal-translator/pull/58#issuecomment-7779346720)
  reported `EEXIST` at `codex-task-scope.lib.mjs:70`. The branch at
  restart lacked the local GameMaker and Zig edits. The advertised
  recovery commit `74b41e20` covered earlier string repetition. Its
  implementation and regressions were already present. The additional
  objects were unavailable through the branch and commit endpoints.
  The replacements below were recreated and tested on the prepared branch.

### Following each input through both translation directions

Use `bun experiments/issue-57-session/standard-input.mjs - sql`,
`ROSETTA_FILE_IO_TARGET=sql bun experiments/issue-57-session/verify-file-input-output.mjs -`
and `bun scripts/check-rosetta.mjs probe-text 469 sql`. Repeat the last
command with page 1541. Substitute each installed target for `sql`.
The dash selects JavaScript alone. Pass a matching Rust executable to run
the second engine. The file suite uses raw bytes, aliases and independent
input programs including JVM class and WebAssembly.

- MATLAB via GNU Octave 8.4.0 split a line on bare carriage returns.
  Reading one byte at a time into a growing buffer preserves embedded
  zero and removes CR only before LF. The implementation and independent
  tests in `af355b35` and `98c365d6` removed three missing inputs.
- The [GameMaker failures](data/2026-12-16-continuation/gml-before.log.gz)
  at lines 11 and 28 required passing stdin to the runner, distinguishing
  empty buffers from allocation capacity and preserving the integer type
  through loop increments. Native tests cover [file contents](data/2026-12-16-continuation/gml6-native.log.gz),
  [line boundaries](data/2026-12-16-continuation/gml-stream.log.gz)
  and comparison across the signed 32-bit boundary. The upstream reports
  reproduce [ARM64 compilation](https://github.com/maiple/opengml/issues/22),
  [counter narrowing](https://github.com/maiple/opengml/issues/23) and
  [64 spurious zero bytes](https://github.com/maiple/opengml/issues/24).
  The [audit](data/2026-12-16-continuation/gml-audit.jsonl.gz) left nine
  missing inputs. CI then detected stale declaration and function fragments
  using `i++` ([153658270797](data/2026-12-16-continuation/job-153658270797.log.gz),
  lines 2596–2603). Regenerating both fixtures restored
  [all 19 fragment tests](data/2026-12-16-continuation/frag-after.log.gz).
- The independent Wasm file reader reassigned a byte slice emitted as a
  Zig constant ([failure](data/2026-12-16-continuation/zig-native.log.gz)
  lines 17–18). Preserve mutability when adapting machine locals. The
  [native checks](data/2026-12-16-continuation/zig2-native.log.gz)
  passed with Zig 0.17.1 and the [audit](data/2026-12-16-continuation/zig2-audit.jsonl.gz)
  left six missing inputs. Swift 1.2 now links its own Darwin byte and
  segmented string functions. Its [source audit](data/2026-12-16-continuation/swift-audit.jsonl.gz)
  left just SQL missing. Native Swift 1 still requires a matching compiler.
- SQLite must evaluate a read once before any write to an alias. Both
  engines materialize byte vectors and paths in temporary tables and
  require a non-null status from the write. Correcting mutable machine
  locals and retaining Java imports made [the file suite](data/2026-12-16-continuation/sql3-native.log.gz)
  pass. At `6fc21b58` the [inventory](data/2026-12-16-continuation/job-153682094109.log.gz)
  line 241 counted 1,707 incomplete tasks.
- For line input, the SQLite shell reads the script separately from
  standard input. Count explicit byte lengths in the extension to retain
  NUL. The recursive query stores the program counter, observation and
  locals per step. A separate scalar query per call handles early returns.
  The readers rebuild and compare transitions to reject altered control
  flow. See [stream](data/2026-12-16-continuation/stream4-stream.log.gz),
  [integer comparison](data/2026-12-16-continuation/stream4-469.log.gz)
  and [palindrome detection](data/2026-12-16-continuation/stream4-1541.log.gz).
  Run `node --test --test-concurrency=1 js/tests/io.test.js js/tests/sqlite-flow.test.js js/tests/rosetta-conformance.test.js`
  ([94 passes](data/2026-12-16-continuation/stream6-tests.log.gz)).
  During the temporary GitHub and crates.io outage,
  `python3 experiments/issue-57-session/sqlite-port-smoke.py`
  [reconstructed all three sources](data/2026-12-16-continuation/port.log.gz)
  with the Rust planners and readers and a limited test tokenizer.
  The hosted tests must also check lexing, type inference, adaptation
  and runtime behavior through the real CLI.
- At `90aac1b8`, `bun experiments/issue-57-session/audit-contracts.mjs - 16 469 1541`
  [reported](data/2026-12-16-continuation/stream4-audit.jsonl.gz) no missing
  targets or round-trip failures and 51, 152 and 144 recovered executions.
  All 88 existing fixture sets are populated. The [strict gate](data/2026-12-16-continuation/stream5-gate.log.gz)
  at line 13 still rejects 1,705 absent contracts out of 1,793.

### Grammar feedback at 17:00–18:10 UTC

The [review](https://github.com/link-foundation/universal-translator/pull/58#issuecomment-7778637854)
requested nested meta-language syntax, licensing and composition by substitution.

- Both engines read the two-space `grammar-document` root and legacy
  records. Run `node experiments/issue-57-session/nest-grammars.mjs --check`
  for the migrated grammar data. The [Rust replay](data/2026-12-16-continuation/nested-rust.log.gz)
  uses the actual Links parser and formatter. The upstream loader rejected
  the identified root ([reproducer](data/2026-12-16-continuation/ml-repro.log.gz)).
  [Meta-language issue 269](https://github.com/link-foundation/meta-language/issues/269)
  requests the same default upstream.
- Original grammar contributions carry the repository Unlicense. Each
  conversion also retains the source text's notices. Fourteen vendored
  imports have thirteen distinct MIT notices since TS and TSX share one.
  Nim uses MPL 2.0 and WAT and JVM use BSD-3-Clause in this catalog.
  `experiments/issue-57-session/grammar-notices.mjs` checks the pinned
  sources. [The tests](data/2026-12-16-continuation/notice-pins.log.gz)
  verify the snapshot. Conversion alone supplies no evidence of permission
  to remove these third-party terms.
- The JavaScript and Rust workspaces now apply qualified `start`, `extend`
  and `replace` bindings over named productions without modifying the
  inputs. Run `bun test js/tests/grammar-workspace.test.js` for ambiguity,
  cycles, source recovery and a merged EBNF and BNF parser. The
  [catalog replay](data/2026-12-16-continuation/notice-catalog.log.gz)
  completed 24 sources with 23 incomplete. Checking substitutions in a
  grammar pair leaves general catalog composition, lowering and behavioral
  verification open.

## 18:39–19:05 UTC. WAT, packaging and sixteen searches

The ANTLR vocabulary importer now resolves named tokens and accounts for
longest matches. WAT supplied real failures for composition. The lexer
skipped valid comment text as well as closing parentheses, rejected raw
non-ASCII characters and accepted invalid escapes. The
[comparison](data/2026-12-16-continuation/wat3-native.log.gz) checks six
modules, six comment cases and 21 strings. See the [replay
instructions](bulk-grammar-conversion.md#wat-vocabulary-and-substitutions).
At `986994d5` the [catalog](data/2026-12-16-continuation/wat3-catalog.log.gz)
has 25 converted and 22 incomplete sources. These counts measure conversion.
They do not establish program semantics.

On `986994d5` the [hosted Rust job](data/2026-12-16-continuation/job-153700843680.log.gz)
failed on lines 11002–11004. The checkout had both new stream fixtures,
but Cargo excluded them from its package. Run
`bun experiments/issue-57-session/check-cargo-fixtures.mjs` to compare
test references against the package manifest. The [first
run](data/2026-12-16-continuation/stream-pkg-red.log.gz) found both gaps.
After `d8315ec3` [all 208](data/2026-12-16-continuation/stream-pkg-green.log.gz)
are included.

The next sixteen contracts exposed three translation defects and a fixture
generator limit.

- Divisor counts used nested loops in helpers. The SQLite inliner treated
  every inner loop as a possible early return. The [failing
  test](data/2026-12-16-continuation/div-helper-red.log.gz) at line 11 now
  passes through the same bounded-loop validation as top-level code. An
  independent sieve also needed a longer prefix to verify all 100 tau numbers.
- Seven machine readers confused explicit stride cursors with visible counters
  copied into temporaries on pages 13057 and 13280. Compare [the recovered
  names](data/2026-12-16-continuation/pds1-audit.log.gz) with [141 passing
  tests](data/2026-12-16-continuation/pds3-machine.log.gz). Declaration order
  distinguishes the two layouts. The ARM64 fixture generator now uses a
  literal pool for large constants following the [assembler
  failure](data/2026-12-16-continuation/pds1-native-13057.log.gz) at line 26.
- Page 11427 used a computed local as a loop bound. SQLite rejected stable
  locals. Both translators now scan nested writes before admitting such
  bounds. [All 27 SQLite tests](data/2026-12-16-continuation/pal2-green.log.gz)
  include the negative case where a nested branch changes the bound.

At `b1186273` [divisors](data/2026-12-16-continuation/div4-audit.jsonl.gz),
[prime digits](data/2026-12-16-continuation/pds1-audit.jsonl.gz) with
[two reruns](data/2026-12-16-continuation/pds2-audit.jsonl.gz),
[representations](data/2026-12-16-continuation/pal2-audit.jsonl.gz) and
[twin primes](data/2026-12-16-continuation/twin1-audit.jsonl.gz) passed
JavaScript checks across 123 profiles and both binary formats. Local
execution covered JavaScript, Python, C, Ruby, WAT, ARM64, LLVM and SQLite
plus both binaries. The [inventory](data/2026-12-16-continuation/new11-inventory.log.gz)
at line 13 leaves 1,689 of 1,793 tasks missing. All 104 existing contracts
have their fixture fields populated. Both engines still require full native
and semantic verification.

## 19:05–19:49 UTC. Hosted failures, language scanners and six more searches

The package check progressed past the missing assets in the previous
run. The [Rust job](data/2026-12-16-continuation/job-153705050128.log.gz)
at lines 11938–11939 now failed in `rust/tests/ontology.rs:2112`. Direct
standard input had become supported in SQLite, so diagnostics were empty.
Commit `bb779a31` checks positive translation and moves the refusal
assertion to a helper with nested input, matching the JavaScript test.
The [next Rust job](data/2026-12-16-continuation/job-153723318219.log.gz)
passed, including that test at line 11899. Its [inventory](data/2026-12-16-continuation/job-153718913785.log.gz)
still failed with 1,689 missing tasks at line 228.

The [Rust and ECMAScript scanner analysis](bulk-grammar-conversion.md#rust-and-ecmascript-scanners)
records three more converted grammars and two upstream parser discrepancies.
The [program replay](grammar-roundtrip.md#reusing-parsers-for-javascript-typescript-and-rust)
now verifies both readings on 110 programs per profile.

The six new tasks at `e18ef190` cover primality flags, equal prime and
composite sums, ascending and descending digit subsets, O'Halloran numbers
and forbidden numbers. The equal-sum loop exposed two independent faults.

1. SQLite used a single recursion bound for assignments and transfers.
   A [160,000-iteration reproducer](data/2026-12-16-continuation/con3-red.log.gz)
   exhausted it. Commit `30b2c0c7` separates 600,000 control steps from
   a 2.4 million row cap. Every arithmetic assignment is still checked.
   The [regressions](data/2026-12-16-continuation/con5-green.log.gz)
   include late overflow and both bounds.
2. `javac --release 8 -g:none` can thread a nested loop's exit directly
   to the enclosing header. The [disassembly](data/2026-12-16-continuation/con4-javap.log.gz)
   shows the test at 114 jumping to 60 while the inner back edge at 153
   goes to 110. Both readers now require matching headers, exit and
   back edges. The [initial failure](data/2026-12-16-continuation/con5-jvm-red.log.gz)
   and [44 passing checks](data/2026-12-16-continuation/con6-jvm-all.log.gz)
   include a jump one byte off the correct target.

The [first five](data/2026-12-16-continuation/con2-audit.jsonl.gz) and
[recovered case](data/2026-12-16-continuation/con6-audit.jsonl.gz) pass
the JavaScript audit for 123 text profiles plus JVM and Wasm binaries.
The local native probes cover the same eight text profiles as the last
batch. [Package checks](data/2026-12-16-continuation/con7-package.log.gz)
cover 209 statically referenced fixtures. The [offline inventory](data/2026-12-16-continuation/con8-inventory.log.gz)
at line 13 reports 1,683 missing tasks out of 1,793.

At 19:36 the [hosted post-test job](data/2026-12-16-continuation/job-153730996009.log.gz)
failed at lines 2082–2109. The shared ARM64 generator in `639e35f8` used
literal loads for large constants, but Even or odd and Sum digits of an
integer still contained `mov`. Reproduce with `bun experiments/issue-57-session/build-list-programs.mjs --check`
and `bun experiments/issue-57-session/build-digit-sums.mjs --check`.
Commit `35ff4024` regenerates only the two affected sources. Both checks,
the other two generators in that job and the [semantic audit](data/2026-12-16-continuation/even-audit.jsonl.gz)
pass. Native probes for [8088](data/2026-12-16-continuation/even-native-8088.log.gz)
and [8845](data/2026-12-16-continuation/even-native-8845.log.gz) each
include ARM64.

## 19:49–20:16 UTC. Recurrences and external scanners

At `4ffca4c3` the [PR inventory](data/2026-12-16-continuation/job-153750779860.log.gz)
at line 241 and the [dispatched check](data/2026-12-16-continuation/job-153750743117.log.gz)
at line 230 recorded 1,683 missing contracts. The live inventory check
succeeded on the same revision. The missing contracts were local.

At `fabde1f3` seven tasks added non-squares, happy numbers, two ways to
compute Catalan numbers, least common multiples and both digital root
variants. The [first run](data/2026-12-16-continuation/rec1-tests.log.gz)
failed on page 9502 at line 15. Tracking the constant first Pascal column
as mutable state used 17 variables where the SQLite reader allows 16.
Keeping that column as the literal one leaves fourteen updated columns,
a row and an answer. The [retest](data/2026-12-16-continuation/rec2-tests.log.gz)
passed. Convolution supplies independent expectations for both Catalan
variants. The [first four](data/2026-12-16-continuation/rec1-audit.jsonl.gz)
and [other three](data/2026-12-16-continuation/rec2-audit.jsonl.gz)
passed JavaScript semantic checks for all 123 profiles and both binary
inputs. The eight native text profiles include SQLite, LLVM and ARM64.
For instance, [page 9502](data/2026-12-16-continuation/rec2-native-9502.log.gz)
checks both directions. The [workflow tests](data/2026-12-16-continuation/rec3-workflow.log.gz)
include the new group. [Inventory](data/2026-12-16-continuation/rec3-inventory.log.gz)
at line 13 reports 117 populated contracts and 1,676 missing.

```sh
bun experiments/issue-57-session/audit-contracts.mjs - 1357 2034 6685 6828 8848 9502 10091
bun scripts/check-rosetta.mjs probe 9502 javascript,python,c,ruby,wat,arm64,llvm,sql
```

Commits `4ffca4c3` and `ec443462` bind Julia and D tokens through
[grammar composition](bulk-grammar-conversion.md#julia-and-d-scanner-composition).
The [replay](grammar-roundtrip.md#five-profiles-and-117-programs-each)
covers 585 inputs in five profiles. All [28 nested documents](data/2026-12-16-continuation/d7-nested.log.gz)
checked cleanly. The hosted matrix, remaining grammar sources and
self-translation are still open requirements.

## 20:17 to 20:28 UTC, arithmetic and helper scopes

The [first SQLite regression](data/2026-12-16-continuation/arith1-before.log.gz)
at line 11 exposes a filter requiring a loop in a closed arithmetic
program. The other failure comes from calls to the named halving, doubling
and evenness functions in Ethiopian multiplication. Commit `a2caa9fd`
admits bounded straight-line computation with bindings and output. It
specializes only pure single-expression integer helpers on named operands.
This avoids duplicating side effects. See the [retest](data/2026-12-16-continuation/arith2-after.log.gz).

The [first eight-page audit](data/2026-12-16-continuation/arith4-audit.jsonl.gz)
lost the counter scope when reading Leonardo numbers and ISBN13 through
SQLite. A [focused failure](data/2026-12-16-continuation/arith5-before.log.gz)
at line 11 reproduces the rejection. Commit `8fd9810c` checks the loop
body with its local counter bound and restores the outer scope. Both
engines have regressions. [All 76 Bun tests](data/2026-12-16-continuation/arith8-sql-tests.log.gz)
pass. The [second audit](data/2026-12-16-continuation/arith6-audit.jsonl.gz)
and native probes for [11638](data/2026-12-16-continuation/arith6-native-11638.log.gz)
and [12659](data/2026-12-16-continuation/arith6-native-12659.log.gz) pass.

Commit `8cbe9669` adds these and five other arithmetic and digit tasks.
The [new cases](data/2026-12-16-continuation/arith4-tests.log.gz)
exercise 123 text profiles, JVM classes and WebAssembly through JavaScript.
The [workflow tests](data/2026-12-16-continuation/arith7-workflow.log.gz)
cover the new group. The [inventory](data/2026-12-16-continuation/arith6-inventory.log.gz)
at line 13 reports 125 populated contracts and 1,668 missing.
The [five-profile replay](grammar-roundtrip.md#five-profiles-and-125-programs-each)
adds 40 successful readings. Full Rust and native verification remain open.

```sh
bun test js/tests/sqlite-flow.test.js js/tests/sql-values.test.js
bun experiments/issue-57-session/audit-contracts.mjs - 1341 2407 11638 11641 12659 13424 13963 13972
bun scripts/check-rosetta.mjs probe 11638 javascript,python,c,ruby,wat,arm64,llvm,sql
```

At `c1117ae2`, [Bun](data/2026-12-16-continuation/job-153769411735.log.gz)
lines 1608 and 3572 identify the same stale D scanner sample digest
after JSON formatting. Regenerating the inventory in `a2caa9fd` fixes it.
[Parity](data/2026-12-16-continuation/arith7-parity.log.gz) checked 4,405
entries with 33 known gaps. [Actionlint](data/2026-12-16-continuation/job-153766888952.log.gz)
lines 35–43 show Docker Hub rate limiting all three image pull attempts
before analysis. The separate [inventory job](data/2026-12-16-continuation/job-153765871076.log.gz)
at line 240 still counted 1,676 missing contracts at that revision.

## 20:28–20:44 UTC on December 16

On `4ffca4c3` the [checks log](data/2026-12-16-continuation/aggregate-49890735418.log.gz)
identifies the inventory at line 104844 and the aggregate failure at line 271. The [superseded run](data/2026-12-16-continuation/aggregate-49897030685.log.gz)
shows cancellation at line 3223 and the inventory failure at line 10985.

Another [Docker Hub failure](data/2026-12-16-continuation/job-153773419958.log.gz)
at lines 35–43 prevented workflow linting. At `7a46e87a` the job verifies
the SHA-256 digest of the official [actionlint archive](https://github.com/rhysd/actionlint/releases/tag/v1.7.12)
and requires ShellCheck and Pyflakes at explicit paths. Compare [two failing
tests](data/2026-12-16-continuation/lint8-before.log.gz) with [73 passing
checks](data/2026-12-16-continuation/lint8-all.log.gz) and [hosted verification](https://github.com/link-foundation/universal-translator/actions/runs/49897812474).

A separate [image build](data/2026-12-16-continuation/job-153776129680.log.gz)
hit the same registry limit at lines 250–256. The mirror worked at line
294, then [setup-buildx](https://github.com/docker/setup-buildx-action/blob/f87e5991a6d7451dcb8d9637bfbc97413f497069/src/main.ts#L134-L147)
pulled the original reference again at lines 427–431. Related reports
include [360](https://github.com/docker/setup-buildx-action/issues/360)
and [510](https://github.com/docker/setup-buildx-action/issues/510).
Commits `b113967e` and `f4e0aa56` pass the selected reference through
the step output to the driver and configure the base image mirror.
[Two failures](data/2026-12-16-continuation/buildx1-before.log.gz) preceded
[13 tests](data/2026-12-16-continuation/buildx2-after.log.gz) and [16 offline
checks](data/2026-12-16-continuation/buildx5-experiment.log.gz) passing.
The full ShellCheck scan exceeded Bun's five-second test default in two
standalone probes. The [standard Node test](data/2026-12-16-continuation/buildx4-shell.log.gz)
passed 20 checks without extending timeouts. Hosted image verification
remains open.

At `7a46e87a` [Rust](data/2026-12-16-continuation/job-153776837415.log.gz)
passed at line 12277. The [dispatch](data/2026-12-16-continuation/job-153776128483.log.gz)
line 229 and [PR](data/2026-12-16-continuation/job-153776208850.log.gz)
line 240 still find 1,668 missing tasks. At `ff4878e6` the
[Python scanner](bulk-grammar-conversion.md#python-layout-and-strings)
passed [60 focused tests](data/2026-12-16-continuation/python9-tests.log.gz).
The Rust formatter read 165 grammar statements and four scanner statements.
The [new inventory](data/2026-12-16-continuation/job-153784116386.log.gz)
at line 241 confirms the same 1,668 missing tasks.

## 20:44–21:09 UTC on December 16

At `03469d0d`, three tasks list primes containing 123, primes starting
and ending in 3 and primes with exactly one odd digit. Each also counts
matches below one million. The reference and independent programs search
different representations. An independent sieve checks the lists and counts.

Lines 3 and 21 of the [initial trace](data/2026-12-16-continuation/pm1-trace.log.gz)
show the SQLite transition limit reached while checking factors. Testing
eight residues modulo 30 in groups skips multiples of 2, 3 and 5.
The independent programs use groups small enough to keep the product of
remainders within signed 32-bit range. Ten readers still rejected an
[independent variable](data/2026-12-16-continuation/pm3-audit.jsonl.gz)
named `end`. Renaming it to `bound` addressed that collision. Separating
the guards then made [two SQL translations](data/2026-12-16-continuation/pm4-audit.jsonl.gz)
exceed the bound. Grouping the guards in pairs brought the
[final traces](data/2026-12-16-continuation/pm5-trace.log.gz) within both
limits without changing either limit.

The [JavaScript audit](data/2026-12-16-continuation/pm5-audit.jsonl.gz)
passed in 123 profiles and both binary formats with 14, 15 and 15 distinct
executions. Native tests for
[13722](data/2026-12-16-continuation/pm5-native-13722.log.gz),
[13734](data/2026-12-16-continuation/pm5-native-13734.log.gz) and
[13748](data/2026-12-16-continuation/pm5-native-13748.log.gz) covered
JavaScript, Python, C, Ruby, WAT, ARM64, LLVM and SQLite. Line 13 of the
[inventory](data/2026-12-16-continuation/pm5-inventory.log.gz) still reports
1,665 missing contracts out of 1,793. Both engines and the full native
matrix remain required.

At `3ef27bf8` the [R scanner](bulk-grammar-conversion.md#r-layout-and-strings)
passed 90 comparison cases and 128 replays. The
[grammar suite](data/2026-12-16-continuation/r6-tests.log.gz) passed 152 tests.
The [nested document check](data/2026-12-16-continuation/r4-nested.log.gz)
covered all 32 converted sources.

At `1aac9e66`, enabling `ROSETTA_TIMINGS=1` in `audit-contracts.mjs`
isolated delays in [Russian round trips](data/2026-12-16-continuation/pm5-audit.log.gz).
The [profile](data/2026-12-16-continuation/natural-before-profile.log.gz)
identified repeated inflection. Both readers tried parsing expressions even
when the next token could not match the template or the last slot ended
before the sentence did. A [failing regression](data/2026-12-16-continuation/natural-failing.log.gz)
shows nine callback invocations instead of four on a short sentence with
a nested operator and a rejected first split.

At `aab3a50e` both readers discard these impossible spans before recursion
and keep the same longest-first order. Run
`node experiments/issue-57-session/natural-search.mjs` for a checked
translation of page 13722. In isolated JavaScript samples the return
translation took [3,423 and 1,171 ms](data/2026-12-16-continuation/natural-before.log.gz)
for minimal Russian and Russian respectively, then
[38 and 19 ms](data/2026-12-16-continuation/natural-after.log.gz) with the
same observable output. The tests assert the visited spans, independent
of elapsed time. All [155 JavaScript natural language tests](data/2026-12-16-continuation/natural-after-tests.log.gz)
passed. The Rust test still requires hosted verification.

## 20:31–21:28 UTC · Hosted builds, exported functions and four searches

- The [hosted checks on 7a46e87a](data/2026-12-16-continuation/ci-49897815821.log.gz)
  ended at 21:18. The Rust suite passed. The Docker Hub rate limit for
  BuildKit (line 105212) and 1,668 missing contracts (108534) failed
  the aggregate at line 270. The mirror changes need a new build.
- The [20:42 run](data/2026-12-16-continuation/ci-49900033456.log.gz)
  had the same inventory count at line 7480. GitHub returned an empty
  log archive for [the cancelled 20:57 run](data/2026-12-16-continuation/49903111260.json.gz).
  The [21:08 run](data/2026-12-16-continuation/ci-49905359735.log.gz)
  found 1,665 missing at line 508. The archive API supplied the available
  logs when the CLI could not assemble cancelled jobs. On `6e44081e`
  the [PR](data/2026-12-16-continuation/job-153809162406.log.gz)
  and [dispatch](data/2026-12-16-continuation/job-153811232708.log.gz)
  reproduced the count at lines 241 and 228.
- At `6e44081e` the [module audit](self-translation.md#exported-text-functions)
  recovered the version separator functions. The general reader still
  rejects 439 executable files.
- At `a81afb0c` the [four searches](../../../examples/rosetta/README.md#integer-searches)
  include a stopping proof for page 14026. The [first plan](data/2026-12-16-continuation/dec1-trace.log.gz)
  could not represent a two-arm branch. Two guarded updates preserve
  the retry condition. The [fifth-power plan](data/2026-12-16-continuation/dec3-tests.log.gz)
  used 17 distinct variables with 16 available SQLite columns. Reusing
  a dead temporary allowed [all four cases](data/2026-12-16-continuation/dec4-tests.log.gz)
  to pass. The [grammar replay](grammar-roundtrip.md#seven-profiles-and-132-programs-each)
  then prompted a second, smaller independent solution for 13965.
- The [initial JavaScript audit](data/2026-12-16-continuation/dec4-audit.jsonl.gz)
  and [replacement for 13965](data/2026-12-16-continuation/dec6-audit.jsonl.gz)
  include all 123 profiles, both binaries and recovered executions.
  Eight native profiles passed for
  [13806](data/2026-12-16-continuation/dec4-native-13806.log.gz),
  [13965](data/2026-12-16-continuation/dec6-native-13965.log.gz),
  [14026](data/2026-12-16-continuation/dec4-native-14026.log.gz) and
  [18177](data/2026-12-16-continuation/dec4-native-18177.log.gz).
  [Inventory](data/2026-12-16-continuation/dec4-inventory.log.gz)
  still fails with 1,661 missing. The full hosted matrix remains required.

## Reserved fixture names

At 21:32 UTC on December 16, [C# grammar replay](grammar-roundtrip.md#eight-profiles-and-132-programs-each)
rejected five fixtures using `base` for an integer. The independent
renderer copied the Python spelling verbatim even where the target
reserves it. The translator already avoided the word on output. Its
reader could still recover a program from these invalid declarations,
so a successful reverse translation missed the error.

Run `bun scripts/check-rosetta.mjs probe-text PAGE TARGETS` with the
native compilers installed. At `8173cb9f` the failures were

| Page  | Targets           | Independent compiler result                                                                     | After `de346986`                                            |
| ----- | ----------------- | ----------------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| 2034  | `csharp,csharp@5` | [CS1001](data/2026-12-16-continuation/cs4-probe-2034.log.gz) at line 25, `base`                 | [pass](data/2026-12-16-continuation/cs6-probe-2034.log.gz)  |
| 13559 | `vb`              | [BC30183](data/2026-12-16-continuation/cs4-probe-13559.log.gz) at line 8, `step`                | [pass](data/2026-12-16-continuation/cs6-probe-13559.log.gz) |
| 13526 | `zig`             | [expected an identifier](data/2026-12-16-continuation/cs4-probe-13526.log.gz) at line 5, `test` | [pass](data/2026-12-16-continuation/cs6-probe-13526.log.gz) |

The independent renderer now reads the lexical keyword sets and allocates
distinct locals before processing expressions. Its own prefix rule
checks later declarations too. The [regression](../../../js/tests/rosetta-integer-search.test.js)
combines `base` and `utbase`, failing [before](data/2026-12-16-continuation/cs-before.log.gz)
and passing [after](data/2026-12-16-continuation/cs6-after.log.gz).
[60 contracts](data/2026-12-16-continuation/cs6-refresh.log.gz) changed in
14 profiles. Some target lists include shadowable library names. The
change avoids those too. The Java and WAT inputs are identical. All
[143 changed programs](data/2026-12-16-continuation/cs6-sources.log.gz)
translated back and produced the expected rows with JavaScript. Full
native execution remains a separate requirement.

## 21:30–21:49 UTC. Workflow runner and remainder operators

The [Bun job on 6e44081e](data/2026-12-16-continuation/job-153817559297.log.gz)
failed on line 322. The trace on line 317 identifies the assertion in
`js/tests/ci-runtime.test.js` at line 37. The same assertion failed on
[line 349 on d0731eb9](data/2026-12-16-continuation/ci-49909243908.log.gz).
The new self-translation step invoked Node in a workflow that requires Bun
for parity fixtures. Reproduce with `bun test js/tests/ci-runtime.test.js`.
Use the Bun setup already present in the Rust job. The [regression](data/2026-12-16-continuation/mod2-before.log.gz),
[corrected command](data/2026-12-16-continuation/mod2-rust.log.gz) and
[57 workflow tests](data/2026-12-16-continuation/mod4-ci.log.gz) distinguish
this from the inventory failures on [6e44081e](data/2026-12-16-continuation/ci-49906919954.log.gz)
and [0939fa9d](data/2026-12-16-continuation/job-153827326357.log.gz) at lines
508 and 240 respectively.

The [initial audit](data/2026-12-16-continuation/mod2-audit.jsonl.gz)
of page 13787 failed on Visual Basic. Translate `let n = 988; n = n % 200;`
to see the [invalid %=](data/2026-12-16-continuation/vb-before.log.gz).
Both writers tested only whether the language supports compound assignment.
Visual Basic and Nim use words for remainder. Require the percent operator
before selecting that abbreviation. Check the word forms, C shorthand,
unchanged addition and semantic [read-back](data/2026-12-16-continuation/vb3-after.log.gz)
in the paired real number suites. The [native VB probe](data/2026-12-16-continuation/vb-probe-13787.log.gz)
recovered 11 coins.

The [four tasks](../../../examples/rosetta/integer-search/modular.mjs)
include the optional pandigital case. [Regeneration](data/2026-12-16-continuation/mod4-build.log.gz),
[focused tests](data/2026-12-16-continuation/mod4-tests.log.gz),
[32 grammar checks](data/2026-12-16-continuation/mod3-replay.jsonl.gz) and
[JavaScript translation checks](data/2026-12-16-continuation/mod4-audit.jsonl.gz)
passed. The latter cover all 123 profiles, both binaries and 63 recovered
executions. Native probes used eight text profiles per task for
[change](data/2026-12-16-continuation/mod2-native-13787.log.gz),
[pandigital primes](data/2026-12-16-continuation/mod2-native-13854.log.gz),
[column maxima](data/2026-12-16-continuation/mod2-native-13952.log.gz) and
[deceptive numbers](data/2026-12-16-continuation/mod2-native-14140.log.gz).
The [inventory](data/2026-12-16-continuation/mod3-inventory.log.gz) still
requires 1,657 more contracts and hosted verification remains open.

## 21:51–21:59 UTC PHP scanner

[Job 153832380870](data/2026-12-16-continuation/job-153832380870.log.gz)
line 240 confirmed the 1,657 remaining gaps at 513cc6f1. The
[PHP scanner](bulk-grammar-conversion.md#php-boundaries-and-interpolation)
now passes 95 comparisons and [136 fixture checks](grammar-roundtrip.md#php-markup-regression).
The [nested documents](data/2026-12-16-continuation/php8-nested.log.gz)
round-trip. The [catalog](data/2026-12-16-continuation/php8-catalog-report.json.gz)
reports 34 conversions, 13 incomplete sources and zero import errors.

## 22:02–22:04 UTC matrix programs

At bc0f9013 the [inventory](data/2026-12-16-continuation/mx2-inventory.log.gz)
has 144 populated fixture sets and 1,649 missing contracts. The eight
[matrix programs](../../../examples/rosetta/integer-search/matrices.mjs)
compute their cells in row order. The independent program walks the spiral
and the odd magic square while the reference computes the value from
each coordinate. The [display helper](../../../examples/rosetta/display-matrix.mjs)
formats the resulting stream. The three pattern tasks use text output for
all profiles, including the terminal and machine targets.

The [tests](data/2026-12-16-continuation/mx2-tests.log.gz) check the
pinned examples, dimensions, and magic sums in every direction.
[JavaScript checks](data/2026-12-16-continuation/mx1-audit.jsonl.gz)
covered 123 profiles, both binaries and 113 recovered executions.
[Grammar replay](data/2026-12-16-continuation/mx2-replay.jsonl.gz)
passed for all 72 inputs in nine profiles. Eight native profiles per
task passed, including SQLite and ARM64. The logs are named
`mx1-native-<page>.log.gz` in the same directory. The new
`rosetta-matrices` group passes [workflow tests](data/2026-12-16-continuation/mx2-ci.log.gz).
The full hosted matrix is still required.

## 22:05–22:07 UTC collections and middle-square iteration

The [five added programs](../../../examples/rosetta/integer-search/collections.mjs)
at b0701042 cover coprime triplets, the lower triangle sum, sorting
squares with repetitions, middle-square numbers and sorting primes.
The reference for 14125 initially used the same local name as a parameter
of its primality test. The [first trace](data/2026-12-16-continuation/lst1-trace.log.gz)
retained a function. Separating the bindings permits
[SQLite lowering](data/2026-12-16-continuation/lst2-trace.log.gz) to 42
statements. The [tests](data/2026-12-16-continuation/lst2-tests.log.gz),
[workflow checks](data/2026-12-16-continuation/lst2-ci.log.gz) and
[45 grammar checks](data/2026-12-16-continuation/lst2-replay.jsonl.gz)
pass. [JavaScript](data/2026-12-16-continuation/lst2-audit.jsonl.gz)
checked all 123 profiles, the binaries and 75 recovered executions.
The five `lst2-native-<page>.log.gz` files in the same directory record
eight native profiles per task. The [inventory](data/2026-12-16-continuation/lst2-inventory.log.gz)
still requires 1,644 contracts and full hosted checks.

## 22:08–22:11 UTC counting primes

The initial 13996 [trace](data/2026-12-16-continuation/pt1-trace.log.gz)
identified the statement at which the reference ran out of control
transitions. Inlining the loop and testing candidates coprime to six
addresses that failure. Even after substituting temporary divisors and
remainders into the next SQLite assignment, the independent program
[still used](data/2026-12-16-continuation/pt3-measure.log.gz) 644,501
transitions for 2,079,991 rows. The [measurement tool](../../../experiments/issue-57-session/measure-integer-rows.mjs)
checks the printed result while counting guard, jump and print rows.
Screening the first eight fixed divisors outside the inner loop
[reduces the counts](data/2026-12-16-continuation/pt4-measure.log.gz)
to 560,720 transitions and 1,911,607 rows. Both limits are unchanged.

At 5e29f806 both [plans](data/2026-12-16-continuation/pt4-trace.log.gz)
are accepted. The [tests](data/2026-12-16-continuation/pt5-tests.log.gz)
reject stale, repeated or nonadjacent uses of temporary values. The
[JavaScript audit](data/2026-12-16-continuation/pt4-audit.jsonl.gz),
[grammar checks](data/2026-12-16-continuation/pt4-replay.jsonl.gz)
and [eight native probes](data/2026-12-16-continuation/pt4-native-13996.log.gz)
pass. [1,643 tasks remain](data/2026-12-16-continuation/pt4-inventory.log.gz).
The [cancelled run at 513cc6f1](data/2026-12-16-continuation/ci-49913358950.log.gz)
uses the available job logs from the Actions archive. The inventory
job was preserved separately before cancellation.

## 22:06–22:14 UTC PHP parser comparison

The released PHP Tree-sitter parser disagreed with PHP lint on eight
cases. The [comparison](bulk-grammar-conversion.md#php-comparison-with-the-released-parser)
links the two new reports and one existing report. Each new report
includes a minimal parser call, the expected behavior, verified workarounds
and suggested code changes.

## 22:15 UTC Magic constant

At 1aabdc57, two bounded searches compute the smallest orders for all
twenty powers of ten. The statement counts from order 3 and labels its
1,000th term order 1003. We use its explicit order. The
[focused test](data/2026-12-16-continuation/mg1-tests.log.gz) compares
both implementations with exact integer boundary checks.
[JavaScript](data/2026-12-16-continuation/mg1-audit.jsonl.gz) recovered
all profiles and the two binaries. [Nine grammar checks](data/2026-12-16-continuation/mg2-replay.jsonl.gz),
[eight native profiles](data/2026-12-16-continuation/mg1-native-13974.log.gz)
and [VB and Zig](data/2026-12-16-continuation/mg2-probe-13974.log.gz) passed.
The hosted inventory failed with 1,644 missing contracts at 24c267d4
(job 153846030338, line 242) and 1,643 at ca9339d3 (job 153848824983,
line 240). The [local inventory](data/2026-12-16-continuation/mg2-inventory.log.gz)
now reports 1,642 missing contracts.

## 22:19–22:38 UTC JVM assembly

At 3c2c7493 the [inventory](data/2026-12-16-continuation/job-153853530678.log.gz)
failed on 1,642 tasks at line 241. The [format check](data/2026-12-16-continuation/job-153854802860.log.gz)
at lines 333–335 flagged the missing paragraph break before the plan
checklist. Commit 4db84562 restored the break. The [aggregate](data/2026-12-16-continuation/job-153855952447.log.gz)
reports both failures at line 289. The earlier [hosted run](data/2026-12-16-continuation/job-153854341015.log.gz)
at 6e44081e also reported the Bun failure at line 270.

Commits d3193582 and 20d54924 address [Jasmin scanner and writer
disagreements](bulk-grammar-conversion.md#jasmin-assembly-and-reserved-words).
The [catalog](data/2026-12-16-continuation/jvm10-catalog-report.json.gz)
has 35 conversions and 12 incomplete sources. The
[grammar tests](data/2026-12-16-continuation/jvm10-tests.log.gz)
and [focused rerun](data/2026-12-16-continuation/jvm11-cup-test.log.gz)
exercise the scanner and substitutions offline.

## 22:39–22:41 UTC list operations

The [five programs](../../../examples/rosetta/integer-search/lists.mjs)
at 137fbdc9 compare distinct row counts, block and single rotations,
row and column traversal, and membership by scanning or by bits. Both
sets of sources retain the duplicates, zero and negative values. The
first generator pass [rejected](data/2026-12-16-continuation/lst1-build.log.gz)
an unsupported comparison. Using a strict integer bound preserves
the same input domain.

[Regeneration](data/2026-12-16-continuation/lst2-build.log.gz)
and [focused tests](data/2026-12-16-continuation/lst2-tests.log.gz)
check the sources and expected numbers. All 50 [syntax replays](data/2026-12-16-continuation/lst2-replay.jsonl.gz)
and the [JavaScript audit](data/2026-12-16-continuation/lst2-audit.jsonl.gz)
passed, including 83 recovered executions. Run
`bun scripts/check-rosetta.mjs probe PAGE javascript,python,c,ruby,wat,arm64,llvm,sql`
for each of [13431](data/2026-12-16-continuation/lst2-native-13431.log.gz),
[13446](data/2026-12-16-continuation/lst2-native-13446.log.gz),
[13447](data/2026-12-16-continuation/lst2-native-13447.log.gz),
[13485](data/2026-12-16-continuation/lst2-native-13485.log.gz)
and [13948](data/2026-12-16-continuation/lst2-native-13948.log.gz).
The [SQLite trace](data/2026-12-16-continuation/lst2-trace.log.gz)
checks control flow separately.

At 20d54924 the [PR run](data/2026-12-16-continuation/ci-49922285923.log.gz)
reported 1,642 missing contracts at line 240 and failed the aggregate
at line 12,715. The hosted [inventory job](data/2026-12-16-continuation/job-153863764951.log.gz)
agrees at line 231. After these additions the [local inventory](data/2026-12-16-continuation/lst2-inventory.log.gz)
reports 156 fixture sets and 1,637 gaps.

## 22:41–22:48 UTC GameMaker grammar

Commit b187c4cc adds [GameMaker syntax and independent comparisons](bulk-grammar-conversion.md#gamemaker-functions-arrays-and-interpolation).
The [catalog](data/2026-12-16-continuation/gml6-catalog-report.json.gz)
reports 36 converted sources, 11 incomplete and no import failures.
The [four grammar suites](data/2026-12-16-continuation/gml6-tests.log.gz)
passed 56 tests. The [focused test](data/2026-12-16-continuation/gml7-peg-test.log.gz)
rechecks the pinned grammar after extracting the common parser-generator
dispatch. The [earlier hosted Rust suite](data/2026-12-16-continuation/job-153864459430.log.gz)
passed at 20d54924 in 389 seconds (line 12,296). It predates the list
and GameMaker commits. At eea190b6 the [inventory](data/2026-12-16-continuation/job-153867777960.log.gz)
confirms 1,637 gaps at line 240.

[Continue with Fortran and sorting](december-16-late.md).
