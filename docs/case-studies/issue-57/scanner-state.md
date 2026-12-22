# Swift, Visual Basic, Ruby, Bash, Perl and Scala scanners

[Previous section](bulk-grammar-conversion.md)

## Swift operators and raw strings

The Swift entry at `a8bf5cf4` has 34 external tokens. Keep the original
generator data and MIT license alongside the Links operations. Fixed
spellings can be ordinary rules. A stack tracks opening hash counts and
quote widths through nested interpolations. The scanner counts nested
comments. Exclude comment starts from both custom operators and division.
Otherwise an unclosed comment such as `/* open` parses as division and
multiplication. Exclude unescaped controls and newlines from single-line
strings and prevent trivia from consuming them between string fragments.

The [61 syntax cases](data/2026-12-18/swift-scanner.jsonl.gz) exposed 48
disagreements in the direct import without the scanner. All 61 match
[Swift 6.4.3](data/2026-12-18/swift-oracles.log.gz) after composition.
The first native parse also revealed [invalid terminal literals](README.md#december-18-swift-terminal-controls).
After correcting the literals, all 198 independent sources parse in Swift
and preserve 66,671 concrete fragments and JavaScript meaning in the
[replay](data/2026-12-18/swift-replay.jsonl.gz). These checks leave
operator precedence outside the examples and general semantic lowering
unverified. Of the 47 grammar sources, 42 have conversions. Bash, Perl,
Ruby, Scala and Visual Basic remain incomplete.

Use the Swift entry alone with the catalog importer, then run

```sh
bun test js/tests/grammar-catalog.test.js -t 'Swift operators'
node experiments/issue-57-session/swift-syntax.mjs
node experiments/issue-57-session/verify-scanner.mjs swift .cache/swift-replay/swift/grammar.json
node --max-old-space-size=192 experiments/issue-57-session/replay-catalog.mjs .cache/swift-replay --steps=4000000
```

## Visual Basic directives and scanner state

The grammar at `1bce7c41` needs case-insensitive keyword boundaries,
line continuations, generic arguments, interpolation and XML literals.
Keep the MIT notice and generator data with the Links scanner operations.
The direct import disagreed with [45 of 61 cases](data/2026-12-18/vb-scanner.jsonl.gz).
Four cases still failed after composing the scanner. In particular,
`#If False Then` failed to suppress invalid syntax on the next line.

The pinned meta-language executor selected the longest trivia match
and discarded its scanner state. The [minimal example](../../../experiments/issue-57-session/scanner-extra.mjs)
pushes a flag on `a` and requires it at `b`. Explicitly parsing `a`
accepted `axb`. Treating the same token as trivia [failed at byte two](data/2026-12-18/scanner-extra-before.jsonl.gz).
Backport the [upstream fix](https://github.com/link-foundation/meta-language/commit/98b6ce0a533773a1d04e209daada318167a19946)
to the pinned executor. Preserve the state after each chosen leaf so
a later token can reclaim a trivia prefix. Both forms [now accept](data/2026-12-18/scanner-extra-after.jsonl.gz)
`axb` and reject `xb`. The materializer verifies both digests.

All 61 cases match [Roslyn](data/2026-12-18/vb-roslyn.jsonl.gz), including
nested inactive branches. All 198 programs parse in Roslyn and [preserve](data/2026-12-18/vb-replay.jsonl.gz)
192,621 concrete fragments and JavaScript meaning. This tests literal
false and zero conditions, without evaluating arbitrary compilation
constants. Of 47 sources, 43 now have conversions. Bash, Perl, Ruby and
Scala remain incomplete.

```sh
node experiments/issue-57-session/scanner-extra.mjs
bash experiments/issue-57-session/csharp-scanner-oracle.sh vb
bun test js/tests/grammar-catalog.test.js -t 'Visual Basic statements'
node experiments/issue-57-session/verify-scanner.mjs vb .cache/vb-replay/vb/grammar.json
node --max-old-space-size=192 experiments/issue-57-session/replay-catalog.mjs .cache/vb-replay --steps=4000000
```

## Ruby operators and heredocs

At `ad907a69`, the unchanged generator data without scanner bindings
disagreed with [51 of 86 syntax cases](data/2026-12-18/ruby-scanner.jsonl.gz).
Keep delimiter pairs on a stack. The current pair governs escapes,
interpolation and nesting. Take heredoc bodies in declaration order on
the first line break. Letting them float as trivia caused a subtle
failure. The parser accepted a squiggly heredoc, but parsed the first
word as a statement and the interpolation as a comment. Check the
concrete spans as well as acceptance. Include single-quoted markers,
tab and space indentation, a pair of documents and reversed terminators.

Of 198 independent programs, the [first replay](data/2026-12-18/ruby-first.jsonl.gz)
rejected 87. In command arguments, a slash or percent followed by a
space could start a literal and consume the next division or remainder.
After excluding these openers, [nine programs](data/2026-12-18/ruby-operators.jsonl.gz)
still exceeded 256 nested rule calls. The call stack on page 11653
showed a new `if` inside the preceding body at offsets 43, 92, 141 and 190. Restrict command arguments and postfix modifiers to the current
line and exclude standalone `end` from statement starts. Leave `x.end`
and `ending` available. The same program now reaches depth 57.

[Ruby 4.0.10 Prism](data/2026-12-18/ruby-prism.jsonl.gz) agreed on all
86 cases and parsed all 198 programs. The [Links replay](data/2026-12-18/ruby-replay.jsonl.gz)
preserves 95,726 fragments and JavaScript meaning. The inputs do not
establish complete Ruby semantics or scope-dependent disambiguation
of shifts from command arguments. Of 47 sources, 44 have conversions.
Bash, Perl and Scala remain incomplete.

```sh
ruby experiments/issue-57-session/ruby-syntax.rb
node experiments/issue-57-session/trace-ruby.mjs 11653
bun test js/tests/grammar-catalog.test.js -t 'Ruby delimiters'
node experiments/issue-57-session/verify-scanner.mjs ruby .cache/ruby-replay/ruby/grammar.json
node --max-old-space-size=192 experiments/issue-57-session/replay-catalog.mjs .cache/ruby-replay --steps=4000000
```

## Bash assignments and expansions

The [initial replay](data/2026-12-18/bash-first.jsonl.gz) rejected five
of 198 programs. Pages 469 and 1541 use a base prefix followed by an
unbraced expansion. Both the grammar and scanner in tree-sitter-bash
0.25.1 match the catalog by SHA-256. Its [WebAssembly parser](data/2026-12-18/bash-radix.log.gz)
reports an error for `x=$((10#$1))` but accepts `x=$((10#${n}))`.
This reproduces [upstream issue 351](https://github.com/tree-sitter/tree-sitter-bash/issues/351).
Allow simple expansions in the same position as braced ones.

Pages 9502 and 11653 exceeded the nesting limit and page 13787 exhausted
the step budget. A command could absorb the next line, including a sibling
condition or assignment. Keep command arguments on the current line,
require adjacent assignment values and reserve file descriptors before
redirects. Check [scanner results](data/2026-12-18/bash-scanner.jsonl.gz)
and concrete spans including the empty assignment before a newline.

[Bash syntax checks](data/2026-12-18/bash-syntax.jsonl.gz) agree on 88
cases and accept all 198 programs. Treat heredoc warnings as failures.
The [Links replay](data/2026-12-18/bash-replay.jsonl.gz) preserved 109,104
fragments and JavaScript meaning under the original step and depth limits.
This does not verify general shell expansion or execution. Of 47 sources,
45 have conversions. Perl and Scala remain open.

```sh
node experiments/issue-57-session/bash-syntax.mjs
node experiments/issue-57-session/bash-radix.mjs .cache/bash-oracle/package/tree-sitter-bash.wasm
bun test js/tests/grammar-catalog.test.js -t 'Bash assignments'
node experiments/issue-57-session/verify-scanner.mjs bash .cache/bash-replay/bash/grammar.json
node --max-old-space-size=192 experiments/issue-57-session/replay-catalog.mjs .cache/bash-replay --steps=4000000
```

## Perl quote operators and attribute scanning

All four artifacts match the catalog at b5093852. In the
[first replay](data/2026-12-18/perl-first.jsonl.gz) even a one-line
comment followed by LF failed. The shared [Unicode property correction](README.md#december-18-native-grammar-whitespace)
fixed the line boundaries. The [next replay](data/2026-12-18/perl-whitespace.jsonl.gz)
still exceeded 200,000 memo cells on 36 programs.

Tracing the executor on page 560 showed that a semicolon after `use strict`
triggered attribute scanning. The recursive attribute rule returned 1,688
possible ends in a single call. Restrict attribute and format content to
positions following their openers. Check [the resulting trace](data/2026-12-18/perl-trace.log.gz)
and retain the page as a test under the same memory limit.

Distinguish a prototype from an attribute argument, a file glob from a
readline handle and a heredoc argument from a shift. Check nested delimiters,
interpolation, replacements, comments, data sections, keywords used as
variable names and the source order of queued heredocs. Editor recovery
markers cannot satisfy missing delimiters. [Perl 5.44.0](data/2026-12-18/perl-syntax.jsonl.gz)
agrees on all 74 [scanner cases](data/2026-12-18/perl-scanner.jsonl.gz)
and accepts all 198 reviewed programs. Use only reviewed inputs for
`perl -c`, since compile-time blocks can execute. The [Links replay](data/2026-12-18/perl-replay.jsonl.gz)
preserves 134,463 fragments and JavaScript meaning. This leaves general
context-sensitive Perl parsing and semantic lowering unverified. Of the
47 sources, 46 have conversions. Scala remains open.

```sh
node experiments/issue-57-session/perl-syntax.mjs
ROSETTA_VERBOSE=1 node experiments/issue-57-session/trace-perl.mjs 560 9691
bun test js/tests/grammar-catalog.test.js -t 'Perl heredocs'
node experiments/issue-57-session/verify-scanner.mjs perl .cache/perl-replay/perl/grammar.json
node --max-old-space-size=192 experiments/issue-57-session/replay-catalog.mjs .cache/perl-replay --steps=4000000
```

## Scala strings and indentation

The four Scala artifacts match revision 5bcbc364. The first conversion
stopped at the end of `"hello"`. The external scanner returns the last text
segment with the closing delimiter. Supply that segment for plain, raw and
interpolated strings. Keep the two comment openers distinct from division.
Use explicit spacing inside directive comments because an extra cannot
consume another extra as ordinary whitespace.

Six of the [first 58 programs](data/2026-12-18/scala-first.jsonl.gz)
failed. Returning a nested conditional stopped at the end of its alternative
on page 469. The precedence of the return forced early reduction. Read the
whole expression instead. On page 13343 the same braced template reached
infix parsing with both an empty stack and an indentation of two. Each
reading explored twenty operator branches. Prefer the ordinary braced
reading only if it reaches the matching brace. The [trace](data/2026-12-18/scala-trace.log.gz)
and regression test use the original four million step limit.

All 72 [syntax cases](data/2026-12-18/scala-scanner.jsonl.gz) meet their
Links expectations. [Scala 3.3.4](data/2026-12-18/scala-syntax.jsonl.gz)
agrees on 71. It rejects the legacy symbol literal `'x` by default,
while the shared grammar accepts it through the quote production.
Record the two expectations separately. The compiler parsed all 198
reviewed programs. The [replay](data/2026-12-18/scala-replay.jsonl.gz)
preserved 192,466 fragments and their JavaScript meaning. This completes
the last individual conversion in the 47-source catalog. The scanner
tests do not establish equivalence for all Scala syntax or semantic
lowering across editions.

```sh
node experiments/issue-57-session/scala-syntax.mjs .cache/scala3-3.3.4/bin/scalac
ROSETTA_VERBOSE=1 node experiments/issue-57-session/trace-scala.mjs 13343
bun test js/tests/grammar-catalog.test.js -t 'Scala indentation'
node experiments/issue-57-session/verify-scanner.mjs scala .cache/scala-replay/scala/grammar.json
node --max-old-space-size=192 experiments/issue-57-session/replay-catalog.mjs .cache/scala-replay --steps=4000000
```

The [checks-only run](data/2026-12-18/ci-50205190451.log.gz) at 15a684a8
finished with 1,595 absent contracts at line 124504. Line 271 identifies
the inventory as the only failed dependency. The [Perl run](data/2026-12-18/ci-50210555909.log.gz)
at b4bb221c reports the same gap at lines 231 and 12969. No task was
credited for passing syntax tests alone.
