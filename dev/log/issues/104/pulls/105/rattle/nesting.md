# Nested comments in Rattle declarations and AnTT propositions

## Upstream check

Before editing either reader I inspected the pinned compiler sources at
`b49407d26f132d3c2dc5433d9f2c59a73d01c19c`. These are two distinct
scanners.

- [Rattle trivia and block length](https://github.com/ever-guild/rattle/blob/b49407d26f132d3c2dc5433d9f2c59a73d01c19c/rattle/compiler/syntax/src/scan.rt#L340-L401)
  counts nested `/*` and `*/` pairs. A closed inner pair leaves the
  outer comment open. An unfinished block has no closed length.
- [AnTT brace matching](https://github.com/ever-guild/rattle/blob/b49407d26f132d3c2dc5433d9f2c59a73d01c19c/rattle/compiler/syntax/src/antt_text.rt#L65-L90)
  counts braces in code. Its [mode transitions](https://github.com/ever-guild/rattle/blob/b49407d26f132d3c2dc5433d9f2c59a73d01c19c/rattle/compiler/syntax/src/antt_text.rt#L188-L301)
  nest `{-` and `-}` and recognize `--` in a gap between words. Strings
  and escaped names have their own modes. The earlier [obligation
  audit](obligations.md) used slash comments to probe empty goals. The
  updated proof tests exercise the upstream delimiters. The existing
  guard against a body consisting only of slash comments remains.

## Observations

| Input | Earlier JavaScript result | Result after the change |
| --- | --- | --- |
| `/* outer /* inner */ } end */ pub struct Data { x: u8 }` | Unexpected closing brace | One leading comment followed by the declaration |
| `/* outer /* inner */ end */` | Introduced a main function | Preserves the comment alone |
| `/* open /* inner */ pub struct Data { x: u8 }` | Accepted the declaration | Unclosed block comment |
| `ensures { {- no {- claim -} -} }` | Accepted a postcondition | Empty AnTT proposition |
| `prove! { {- no {- claim -} -} };` | Accepted a goal | Empty AnTT proposition |
| An associated ghost definition or typed default containing `{- } -}` | Unexpected closing brace | Preserves the proposition through a second translation |

The [JavaScript tokenizer](../../../../../../../js/src/formal/rattle-macros.js)
and [Rust tokenizer](../../../../../../../rust/src/formal/rattle_contracts/macros.rs)
advance over each nested block with a depth counter. The
[Rust reader](../../../../../../../rust/src/formal/rattle_contracts.rs)
checks the closing status before attaching comments. Both readers use
the original offsets to preserve multiline terms and switch back to
Rattle after a proposition. Tests cover inline method goals, ordinary
functions, ghost fields, escaped names, strings and `--` inside a word.

## Verification and limits

```sh
bun --smol test js/tests/rattle-{prover,contracts,values,examples}.test.js
```

The focused run passed 337 tests in four files. ESLint, Prettier,
rustfmt and the whitespace diff check passed. A separate JavaScript
tokenizer probe nested each delimiter pair 4,096 times around `λ}`
and appended ` x`. Each input produced two tokens, with `x` at index
16,387. See the [JavaScript cases](../../../../../../../js/tests/rattle-prover.test.js)
and [paired Rust cases](../../../../../../../rust/tests/rattle/compiler.rs).

Upstream behavior was checked from pinned source. This pass did not
execute the upstream compiler, Rust tests, corpus or proof verifier.
The tokenizer handles comment boundaries in recognized proof headers.
AnTT layout and proposition validity still require the upstream tools.
The standalone grammar document and other language readers were outside
this change.
