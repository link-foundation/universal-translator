# Replaying grammar imports through Links

The grammar package entry exposes `roundTripGrammars(descriptors, source, limits)`.
Give each independent description of the same language a unique source ID.
For example, the following uses the checked-in fixtures from the repository root.

```js
import { readFileSync } from 'node:fs';
import {
  roundTripGrammars,
  reconstructConcrete,
} from './js/src/grammar/index.js';

const fixtures = JSON.parse(
  readFileSync('data/grammar-interchange.json', 'utf8')
);
const descriptors = fixtures.map(({ format, source }) => ({
  id: format,
  language: 'greeting',
  format,
  source,
}));
const { links, syntax } = roundTripGrammars(descriptors, 'hello мир');
console.log(links.get('antlr'));
console.log(reconstructConcrete(syntax));
```

Each importer produces a grammar that is serialized to Links and loaded in
a fresh workspace. The second parser consumes the first CST's reconstructed
text. Both executions must accept it and agree on leaves, production spans
and diagnostics. The fixture set includes Pest (PEG), ANTLR and Tree-sitter
JSON. For PEG.js use the existing `importPegjsGrammar` converter in
`scripts/pegjs-grammar.mjs`, inspect its lowering diagnostics and supply
its `links` text as a descriptor with format `links`.

The merged stream splits at the union of UTF-8 leaf boundaries. Each
fragment takes its display kind and type from the first grammar.
`fragment.leaves[i]` indexes the original token or trivia in
`syntax.readings[i].children`. Each production's `reading` selects its
original tree and grammar provenance. This preserves competing analyses.
Use workspace `merge()` separately for rule reconciliation.

Run `node experiments/issue-57-session/grammar-roundtrip.mjs` for the
dependency-free byte and trivia checks. The JavaScript suite includes
`js/tests/grammar-roundtrip.test.js` for the full import path.
The check establishes agreement on supplied examples only. It does not
infer a grammar from arbitrary programs, recover original grammar-file
formatting from Links, or establish semantic equivalence across languages.

## Rust and JavaScript agreement

Both entry points require one language and edition per call. Omitted
editions default to the empty string. The merged CST records the edition,
and each original reading keeps the source ID, revision and URL.

Rust callers use `grammar_workspace::round_trip_grammars(&sources, text, &limits)`
with a slice of `GrammarSource` and `FeatureParseOptions`. The returned
`GrammarRoundTrip` stores the merged `syntax`, serialized `links` and
`readings` side by side so the original executor outcomes stay accessible.
A fragment's leaf index for reading `i` refers to
`result.readings[i].syntax.nodes("children")`. The Rust integration tests in
`rust/tests/grammar_workspace.rs` use the same nine interchange fixtures.

## Replay against the pinned catalog

Use the repository root and the downloaded grammar inputs. The first
command updates the conversion report. The second exits nonzero if any
grammar rejects a supplied source or the recovered program fails semantic
comparison. Append page IDs after the directory to select specific tasks.

```sh
(ulimit -s 4096; node --max-old-space-size=256 --stack-size=896 scripts/import-grammar-catalog.mjs data/grammars/catalog.json .cache/grammar-catalog)
(ulimit -s 4096; node --max-old-space-size=208 --stack-size=896 experiments/issue-57-session/replay-catalog.mjs .cache/grammar-catalog)
bun test js/tests/grammar-roundtrip.test.js
```

The [December 16 report](data/2026-12-16-continuation/grammar-catalog-report.json.gz)
classifies 22 of 47 conversions as complete at the syntax level, including
Go, C++ and SQL. Another 25 have incomplete conversion. The
[program results](data/2026-12-16-continuation/replay-all.jsonl.gz) cover
1,099 reviewed sources with a matching language and edition in this
catalog. There were 1,286 attempts and 582 accepted readings. Among the
704 rejections, 152 exceeded the 120,000-step limit. These remain unresolved.
A rejection can also indicate a grammar limitation or an unsupported
construct in the converted grammar.

For 482 programs the merged tree reproduced the original bytes and the
JavaScript translator confirmed recursive equivalence after reading those
bytes. One hundred of these had two successful readings, covering C (25),
Go (28), Java (27), JavaScript (2), Rust (1) and TypeScript (17).
The experiment tests executable drafts even if their conversion is partial.
Rejected alternatives remain visible in each row. This comparison still
uses the existing language reader for semantics. It leaves independent
semantic lowering from each imported grammar and native behavior open.

## Replay across 88 tasks on December 16

The [Lua run](data/2026-12-16-continuation/replay-lua.jsonl.gz) checked
3,166 programs on 78 tasks. Dart string handling and two GNU dialects then
changed. For those three targets, replace the earlier rows with the
[Dart](data/2026-12-16-continuation/replay-dart.jsonl.gz) and
[GNU assembler](data/2026-12-16-continuation/replay-asm5.jsonl.gz)
reruns. A sorted comparison of target, page ID, revision and SHA-256
confirmed the inputs were identical. The
[ten new searches](data/2026-12-16-continuation/replay-pairs.jsonl.gz)
supply 410 additional programs.

Across these runs 3,576 programs received 4,101 grammar readings. Of
1,242 accepted readings, 138 pairs described the same program in two
grammars. All 1,104 programs with at least one successful reading retained
their concrete bytes and meaning. There were 2,859 rejected readings,
including 1,339 that exhausted the existing step budget. One grammar can
reject a program that another accepts. Consequently 2,472 programs lack
a successful reading. Preserving bytes still requires the separate
language reader to recover the program's meaning.

## Reusing parsers for JavaScript, TypeScript and Rust

`createGrammarRoundTrip` compiles the original and the Links-restored
grammar independently once per profile. Each invocation parses a fresh
program with both parsers, compares concrete structure and re-emits the
source. Reusing the grammar avoids repeating the conversion for every
file. `experiments/issue-57-session/replay-catalog.mjs` groups the work
by profile to keep only one pair of parsers live.

The initial [312 inputs](data/2026-12-16-continuation/es6-replay.jsonl.gz)
hit the previous 120,000-step probe limit in 481 of 624 readings. At the
workspace default of one million steps, the [same inputs](data/2026-12-16-continuation/batch3-replay.jsonl.gz)
hit that limit 50 times. Replaying only the two affected
[Rust](data/2026-12-16-continuation/rust-batch4-replay.jsonl.gz) and
24 [TypeScript](data/2026-12-16-continuation/typescript-batch4-replay.jsonl.gz)
programs with `--steps=4000000` recovered all of them. The program
digests match across runs. [Six more tasks](data/2026-12-16-continuation/con9-replay.jsonl.gz)
add 18 programs. Both readings and the JavaScript semantic comparison
now pass for these 330 inputs across 110 tasks. This measures only three
profiles and does not prove semantic lowering for arbitrary concrete trees.

### Five profiles and 117 programs each

The [Julia replay](data/2026-12-16-continuation/julia3-replay.jsonl.gz)
adds 110 inputs. [Seven recurrence tasks](data/2026-12-16-continuation/rec3-replay.jsonl.gz)
add 28 readings across JavaScript, TypeScript, Rust and Julia. The
[D replay](data/2026-12-16-continuation/d5-replay.jsonl.gz) adds 117 inputs.
Together with the previous 330 inputs, all 585 combinations reconstructed
the source and passed the independent semantic comparison in JavaScript.
Only JavaScript, TypeScript and Rust in this set have two grammar sources.
Reproduce with `node experiments/issue-57-session/replay-catalog.mjs CACHE --steps=4000000`
using a catalog restricted to these five targets. These are fixture
programs and do not provide evidence about arbitrary modules.

## Five profiles and 125 programs each

The [eight arithmetic cases](data/2026-12-16-continuation/arith6-replay.jsonl.gz)
in `8cbe9669` add 40 inputs to the previous 585. All 625 preserve bytes
and meaning. JavaScript, TypeScript and Rust account for 375 inputs with
two successful readings. Julia and D account for 250 with one each.

## Python as a sixth profile

[Python replay](data/2026-12-16-continuation/python9-replay.jsonl.gz)
adds 125 successful byte and meaning checks. Together with the preceding
five profiles this gives 750 successes. Half the programs have two
successful grammar readings. Python, Julia and D each contribute 125 with
one reading. A fixture replay does not establish full language support.

## Seven profiles and 128 programs each

The [six-profile extension](data/2026-12-16-continuation/pm5-replay.jsonl.gz)
adds 18 successful readings for three prime searches. The
[R replay](data/2026-12-16-continuation/r5-replay.jsonl.gz) contributes 128. Together with the preceding 750 programs, all 896 programs preserve
bytes and meaning. The JavaScript, TypeScript and Rust inputs account for
384 programs with two accepted grammars. Julia, D, Python and R contribute
512 programs. The [R case study](bulk-grammar-conversion.md#r-layout-and-strings)
covers layout, delimiters and native comparison.

## Seven profiles and 132 programs each

The [decimal replay](data/2026-12-16-continuation/dec4-replay.jsonl.gz)
initially passed 26 of 28 programs. On page 13965 the six nested loops
and unrolled digit operations exhausted four million parse steps in
TypeScript and Julia. The independent program now increments a sequence
of ordered digits and computes the power sum in a loop. A
[second replay](data/2026-12-16-continuation/dec6-replay.jsonl.gz)
passed all seven profiles for that page at the original step limit.
This gives 924 successful byte and meaning checks. Larger programs can
still exhaust the parser budget.

## Eight profiles and 132 programs each

The first [C# pass](data/2026-12-16-continuation/cs4-replay.jsonl.gz)
accepted 127 programs and rejected five invalid declarations. The
[corrected sources](data/2026-12-16-continuation/cs6-replay.jsonl.gz)
complete that profile. Across eight profiles, 1,056 programs reconstruct
the original bytes and pass the JavaScript engine's meaning check.
[Native comparisons](december-16.md#reserved-fixture-names) confirm
the rejection was warranted.

## PHP markup regression

A byte round trip can hide an opaque program. The
[initial PHP replay](data/2026-12-16-continuation/php2-replay.jsonl.gz)
returned only 905 concrete fragments across 136 fixtures. With opening
tags and interpolation bound, the [same programs](data/2026-12-16-continuation/php8-replay.jsonl.gz)
produce 68,402 fragments. All 136 regenerate their input and pass the
separate JavaScript meaning check. Negative syntax tests guard against
treating the entire program as markup. Fragment counts alone cannot
verify semantic lowering.
