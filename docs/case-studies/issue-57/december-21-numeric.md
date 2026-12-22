# Real counters, arrays and exact integer output

[Previous section](december-21.md)

## Real counters and callbacks

[Page 796](../../../examples/rosetta/priority/integration.mjs) exercises
left, right and midpoint rectangles, trapezoids and Simpson's rule.
The four independent programs share seven sets of arguments, including
the two multi-million panel examples, one panel, reversed limits and
a zero-width interval. The reference uses closed forms for the linear
integrals and direct per-panel weights for the other two functions.

The [first execution](data/2026-12-21/batch160-native.log.gz) passed
8 of 17 checks. Lines 3–13, 17–27 and 53–64 show Python rejecting
floating point arguments to `range`. At line 30 Rust rejected
`Range<f64>` with E0277. The loop recognizer replaced a repeated real
increment with an integer range. Both implementations now preserve
the real loop, including when a later type inference pass discovers
the start or bound. [The counter test](data/2026-12-21/batch160-loops-before.log.gz)
includes a positive integer control. [The first correction](data/2026-12-21/batch160-loops-after.log.gz)
also exposed a redundant Go conversion inside the loop.

Lines 1–2 and 65–66 show the second problem. Run
`bun --smol experiments/issue-57-session/trace-real-callback.mjs`.
The [original trace](data/2026-12-21/batch160-trace.log.gz) assigned
`function<integer;real>` before connecting the array input at the call
site. This changed real division during Rust read-back. The type
solver now resolves elements and arithmetic together before defaulting
unconstrained arrays. [The new trace](data/2026-12-21/batch160-trace-after.log.gz)
shows a real argument and result. [All 17 checks](data/2026-12-21/batch160-retry-native.log.gz)
passed with `bun --smol experiments/issue-57-session/priority-probes.mjs - 796`
on the JavaScript engine. The [additional probe](data/2026-12-21/batch160-extra.log.gz)
lists missing independent and binary inputs. The [inventory](data/2026-12-21/batch160-inventory.log.gz)
records 1,162 inputs for each priority language, 529 partial contracts
and 631 absent tasks.

### Go array initialization

The [callback regression](data/2026-12-21/batch160-callback-after.log.gz)
also exposed a silent change from 0.5 to zero. The Go writer only
expanded declarations. A [nested constructor](data/2026-12-21/batch160-nested-before.log.gz)
became `make([]float64, 2)` without its fill. A computed initializer
in a loop could also run once per element. Both writers now pass
length and fill to a scoped function, preserving order and evaluating
each once even for zero elements. Both readers verify the whole
function before restoring the array operation. An edited store is
a negative test. Run `bun --smol experiments/issue-57-session/trace-go-fill.mjs`
to compare [native Go output and the generated program](data/2026-12-21/batch160-go-trace.log.gz).
The [five targeted suites](data/2026-12-21/batch160-go2-unit.log.gz)
passed 810 checks. [Parity inventory verification](data/2026-12-21/batch160-go2-parity-verified.log.gz)
still distinguishes 33 known gaps.

### Hosted checks and D array growth

The [earlier hosted run](data/2026-12-21/manual-50733872838.log.gz)
recorded the conditional registration warning at lines 165023–165030.
The [draft at 2c7dfc85](data/2026-12-21/checks-50747657980.log.gz)
failed the inventory at lines 580–780 and a D assertion at lines
12673–12678. The corresponding [Bun job](data/2026-12-21/job-156598945418.log.gz)
at line 1957 and [Rust job](data/2026-12-21/job-156598945513.log.gz)
at lines 13003–13011 expected a fixed-storage error. D now has a
growable slice and can read its current length on every append.
[GDC printed 10](data/2026-12-21/batch160-slice.log.gz). Both tests
check the successful D translation and keep the negative checks
for fixed storage.

## Real columns and disk unions

Five more pinned tasks now have independent programs in Python,
JavaScript, Rust and Go. Rebuild the [fixtures](data/2026-12-21/batch165-rebuild.log.gz)
with `node experiments/issue-57-session/build-priority.mjs --check 800 8946 12288 12274 12768`.
Run `bun --smol experiments/issue-57-session/priority-probes.mjs - 800 8946 12288 12274 12768`
to execute the originals and all twelve directed translations through
the JavaScript engine. The [shard test](data/2026-12-21/batch165-shards.log.gz)
checks membership separately.

- [File output](data/2026-12-21/batch161-native.log.gz) checks two runs
  with independently selected significant digits in each column, including
  the requested three and five. Trailing zero removal, three-digit
  exponents, rounding across a power of ten, negative signs and replacing
  existing files all affect the observed bytes.
- [Circle union](data/2026-12-21/batch162-native.log.gz) gives 21.565037
  for the supplied 25 disks. Split the upper and lower boundaries at
  intersections and integrate the exposed arcs. This avoids dependence
  on grid spacing. Testing arc midpoints against all disks takes cubic
  time overall, with linear scratch space. Near tangency the distances
  are sensitive to floating point rounding. The inverse tangent uses
  angle reduction and twelve Taylor terms with truncation bounded by
  `8 tan(π/16)^25 / 25`. Eight additional checks include overlapping,
  duplicate, disjoint, tangent and zero-area disks.
- [Network reduction](data/2026-12-21/batch163-native.log.gz) accepts
  positive decimal edge resistances. It eliminates internal vertices by
  star-mesh conversion. Both grids, the Wheatstone bridge, the
  ten-resistor network, parallel edges, identical terminals, an open
  circuit and a balanced bridge test connectivity and conductance.
- [Postfix reduction](data/2026-12-21/batch164-native.log.gz) encodes
  series as 0 and parallel as −1 among positive resistances. A recursive
  reference divides current through parallel branches and checks the
  stack programs. Current is volts divided by ohms, following the
  example. [All 19 rows agree after whitespace normalization](data/2026-12-21/batch164-reference.log.gz)
  and both network representations give 10 ohms at the terminals.
  The original [brace](data/2026-12-21/batch163-original-lint.log.gz)
  and [template](data/2026-12-21/batch164-original-lint.log.gz)
  findings were corrected before verification.
- [Pisano periods](data/2026-12-21/batch165-retry-native.log.gz) use
  the least common multiple of the prime-power periods. For an independent
  check, iterate the invertible recurrence directly on the original modulus
  until the initial pair returns, bounded by the number of possible pairs.
  The [227 calls](data/2026-12-21/batch165-retry-build.log.gz) cover the
  squares of the six primes below 15, all 41 primes below 180 and every
  modulus from 1 through 180.

### Hosted verification and remaining inventory

The [earlier complete run](data/2026-12-21/manual-50742042817.log.gz)
failed inventory at lines 193635–193834. Both native matrices passed.
The [next run](data/2026-12-21/manual-50747714227.log.gz) includes the
D assertion failures in Rust and Bun near lines 13274 and 15278.
After the assertion fix, [the draft at da53e414](data/2026-12-21/checks-50750757721.log.gz)
passed Bun and twelve directions on 1,162 contracts at lines 821–838.
The inventory failure at lines 608–807 propagated to pipeline status
at line 21774. The [hosted Rust tests and parity check](https://github.com/link-foundation/universal-translator/actions/runs/50750743803/job/156607489674)
passed at the same commit.

With these five additional inputs the [strict inventory](data/2026-12-21/batch165-inventory.log.gz)
reports 1,167 per priority language. There are 633 populated, 534
incomplete, 626 absent and zero stale contracts. Neither a populated
contract nor the four-language probe certifies native behavior in all
profiles and both binary formats.

## Lua path operations and exact integer output

The [52ab6747 draft](data/2026-12-21/checks-50754283371.log.gz) reported
633 populated tasks at line 286, failed the inventory at line 485 and passed
1,167 comparisons in each of twelve directions at lines 499–516.
The [full workflow on da53e414](data/2026-12-21/manual-50750743803.log.gz)
also found a TypeScript regression in both engines at lines 146973–147006.
Read-back of page 796 changed a real variable declaration and while loop
into an integer counting loop. The JavaScript-family writers had discarded
the decimal marker on integral real constants. The [small failing test](data/2026-12-21/batch166-real-before.log.gz)
and [native probe](data/2026-12-21/batch166-ts-before.log.gz) reproduce the
mismatch. Preserving the explicit fractional part in JavaScript, ES5 and
TypeScript restores [the native TypeScript case](data/2026-12-21/batch166-typescript796.log.gz)
and [the regression suite](data/2026-12-21/batch166-real-unit.log.gz).
The [four-profile comparison](data/2026-12-21/batch166-all.jsonl.gz) checked
534 inputs per profile after the radix work. Both TypeScript and ES5 passed
all 534 in the JavaScript engine. The local machine could not launch the
[ES5 binary](data/2026-12-21/batch166-ts.log.gz). Its native test runs in CI.

For Lua, compare [477 of 534 before](data/2026-12-21/batch166-lua.jsonl.gz)
with [518 after the first changes](data/2026-12-21/batch166-next.jsonl.gz).
The [initial probes](data/2026-12-21/batch166-red.log.gz) showed distinct
failures. A single computed interpolation needs an explicit conversion,
and a boolean cannot be concatenated directly. Two-argument `table.insert`
on an unshadowed library appends to an array. Anonymous function expressions
capture their surrounding variables. The common library now distinguishes
argument zero from user arguments and consumes one validated scalar on
standard input. Both readers and writers preserve these distinctions.

Page 1658 and page 2221 required radix operations. Lua 5.1 converted
large exact numbers to [rounded scientific notation](data/2026-12-21/batch166-boundary.log.gz).
The integer writer uses fixed zero-place decimal formatting with a
canonical zero. The reader checks the helper body before recognizing
the conversion. A changed format remains legal Lua and has different
meaning. The [focused tests](data/2026-12-21/batch166-finalradio-unit.log.gz)
cover this change. Run `bun experiments/issue-57-session/radix-native.mjs lua lua@5.1`
to compare [210 results per interpreter](data/2026-12-21/batch166-green-boundary.log.gz)
against signed BigInt conversions in bases 2 through 36, including overflow.

The final 14 cases needed 11 filesystem operations. Stock Lua has no
directory iterator, symlink inspection or file descriptor truncation.
The optional [POSIX module](../../../common-library/ut_filesystem.c)
reuses C predicates and truncation, checks for embedded NULs in paths
and sorts UTF-8 bytes independent of locale. Names go directly to POSIX
calls. The [linked path probe](data/2026-12-21/batch166-linked.log.gz)
checks hidden names, dangling links, supplementary characters, negative
and nondecreasing sizes, and the resulting files inside a temporary tree.
The [14 case rerun](data/2026-12-21/batch166-fs-probe.log.gz) passed with
both interpreters. See [the build instructions](../../../common-library/README.md#filesystem-operations).

The [complete native rerun](data/2026-12-21/batch166-full.log.gz) passed
534 cases each with Lua 5.4.4 and 5.1.5. Reproduce from the repository root
with matching Lua development headers installed and `lua5.1` on PATH.

```sh
bun --smol experiments/issue-57-session/priority-readback.mjs lua > /tmp/ut-lua.jsonl
pages=$(jq -r '.pageid' /tmp/ut-lua.jsonl | paste -sd,)
LUA=lua5.4 bun --smol experiments/issue-57-session/probe-rosetta-targets.mjs "$pages" lua,lua@5.1 -
```

These are JavaScript-engine translations. The [254 focused tests](data/2026-12-21/batch166-path-unit.log.gz),
[golden comparison](data/2026-12-21/batch166-fs-checked.log.gz) and
[parity inventory](data/2026-12-21/batch166-fs-parity-verified.log.gz)
are separate checks. CI exercises the recovered cases with both engines.
Independent input programs and the remaining task profiles still count
against the full inventory.

All 588 [integer fixture comparisons](data/2026-12-21/batch166-integer-fixtures.log.gz)
matched, including 378 Gaussian prime outputs at line 2135. JDK 25 reports
that the Java 8 release target is obsolete. The fixture check deliberately
keeps the existing class file version for compatibility.

Continue with [the hosted results, two high precision programs and the R investigation](december-21-more.md).
