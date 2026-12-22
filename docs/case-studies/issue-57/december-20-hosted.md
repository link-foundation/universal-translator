# December 20 hosted checks

[Previous section](december-20.md)

## Fourteenth hosted run and 752 priority inputs

At 04c2b709 the complete [manual log](data/2026-12-20/manual-50596476738.log.gz)
reports the inventory failure at line 275. At 389bdef3 the
[pull request log](data/2026-12-20/pipeline-50599209751.log.gz) records
the inventory failure at 779, 4,323 Bun passes at 14,827–14,829 and
the aggregate failure at 15,143. The [link check](data/2026-12-20/checks-50599209772.log.gz)
passed. The [pull request inventory](data/2026-12-20/job-156130089130.log.gz)
and [manual inventory](data/2026-12-20/job-156130071892.log.gz) show the
same gaps. The first log counts 495 populated, 190 partial and 1,108
absent inputs at lines 285–286 and 8,220 successful direct checks at
498–517. Rust and the three priority shards in the
[manual run](https://github.com/link-foundation/universal-translator/actions/runs/50599202274)
passed.

### Testing output away from the original four languages

We used the same independent JavaScript source and expected output twice
more. For both C and Ruby, each engine must emit a program, recover its
ontology, execute it and execute the recovered JavaScript. These checks
are now part of the hosted priority jobs. A generated program cannot
supply an independent source. Several programs that passed all twelve
directions exposed new failures here.

- In the binomial transform an array alias took the result of a function
  that returned its first argument. The [original C reader](data/2026-12-20/round17-alias-red.log.gz)
  lost track of the count at the first return. Both engines now check the
  identity of the input on every return path, preserve its pointer width
  and reject different inputs or lengths. The [native check](data/2026-12-20/round17-alias-native.log.gz)
  exercises page 18610 with undefined behavior detection.
- The [next C run](data/2026-12-20/round18-final-c-native.log.gz) failed
  only at line 35. An empty array argument on page 12448 looked like
  a single zero when no length query appeared. Carry the logical count
  even for unused lengths. The [retest](data/2026-12-20/round18-empty-native.log.gz)
  includes all 9,408 reduced Latin squares of order six.
- Ruby treated uppercase locals as constants and suppressed a second
  newline after a string already ending in LF. The [five discrepancies](data/2026-12-20/round17-final-ruby-native.log.gz)
  at lines 19, 41, 137, 175 and 216 led to reversible local names and
  explicit output terminators for text. The [repeat run](data/2026-12-20/round18-final-ruby-native.log.gz)
  passed all 205 programs.
- The [C++ comparison](data/2026-12-20/round21-reader-diff.log.gz)
  improved from 116 to 205 matching programs. The readers distinguish
  integer decimal conversion from floating-point formatting and
  distinguish list initialization of a string vector from its count and
  fill constructor. [Four native examples](data/2026-12-20/round21-reader-native.log.gz)
  independently exercised those spellings.
- The [100 prisoners compiler error](data/2026-12-20/round18-priority-12623-red.log.gz)
  at line 2 exposed an incomplete keyword table. Both writers now
  include the [Rust reserved keywords](https://doc.rust-lang.org/reference/keywords.html#reserved-keywords)
  and keep `box` distinct from `box_`. The
  [original input](data/2026-12-20/round18-priority-12623-red.json.gz)
  passed [all 19 checks](data/2026-12-20/keywords19-native.log.gz).

### Machine text and the next failures

In a [205-program comparison](data/2026-12-20/readback18.jsonl.gz)
44 cases stopped at substring extraction in both JVM and WebAssembly.
Both engines now lower the three-operand operation to the host runtime,
including its argument register on native targets. The runtime clamps
the exclusive end by Unicode scalar count. We tested negative and
oversized bounds, embedded NUL, combining marks, supplementary characters
and invalid handles. See [native checks](data/2026-12-20/slice18-native.log.gz)
and the [independently assembled class](data/2026-12-20/slice18-jvm.log.gz).

Of those 44, [33 ran in WebAssembly](data/2026-12-20/slice18-drafts.log.gz).
Ten more stopped at text array parameters. The machine representations
already stored the handles and the type annotations. The lowering
pass restricted parameters to numeric arrays. After accepting text
arrays in both the call and signature checks, [seven readers](data/2026-12-20/arrays19-tests.log.gz)
and [four native paths](data/2026-12-20/arrays19-native.log.gz) passed
a case with an emoji and an empty array. A [retest of the 77 failures](data/2026-12-20/arrays19-drafts.log.gz)
passed 67. The remaining ten divide into two identifier collisions, three
boolean recoveries, a loop, one growing array and three array returns.
This separation makes it possible to test each cause with a smaller
program before repeating the entire group.

### Contracts, readers and outstanding work

The [inventory](data/2026-12-20/sixteenth-inventory.log.gz) and [summary](data/2026-12-20/sixteenthsummary.md.gz)
now show 531 populated, 221 partial, 1,041 absent and zero stale inputs.
The [first](data/2026-12-20/round17-priority-summary.log.gz) and
[second](data/2026-12-20/round18-priority-summary.log.gz) sets of 31
four-language programs passed 527 probes. The [task list](../../../examples/rosetta/priority.md)
records what each checks. Thirty-six further programs have inputs for
all profiles. The final fifteen passed [39 focused tests](data/2026-12-20/round19-integer-final.gz),
[45 C and SQLite executions](data/2026-12-20/round19-integer-native.gz)
and [regeneration](data/2026-12-20/round19-integer-regen.gz). The
[bitmap adapter](../../../examples/rosetta/integer-search/algorithms.md#small-portable-pixmaps)
uses packed channels. Run `node experiments/issue-57-session/render-tiles.mjs`
to compare each program with its expected pixels and render the P3 output.

![Input pixels, median threshold, interpolation and antialiasing](rosetta-pixels.png)

Grouped Go constants, literal Python defaults and simultaneous assignments
raised the count of readable published blocks to 1,911 of 8,665. The
[three](data/2026-12-20/round18-reader-diff.log.gz) [reader](data/2026-12-20/round19-reader-diff.log.gz)
[comparisons](data/2026-12-20/round20-reader-diff.log.gz) show no losses.
The count splits into 663 Python, 645 JavaScript, 373 Go and 230 Rust.
The [parity inventory](data/2026-12-20/parity19.log.gz) has 4,513 entries
including 33 gaps. The [whole-module audit](data/2026-12-20/self-audit19.jsonl.gz)
still recovers only ten JavaScript, five Rust and three declaration files
among 465 inputs. Module forwarding, live bindings and executable
initializers need separate checks. All missing inputs and semantic
obligations remain open.
