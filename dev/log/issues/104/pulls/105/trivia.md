# UT-16.2 · Comment delimiters after operators

The [earlier audit](../../../89/pulls/91/trivia.md) covered comments attached
to files, declarations and statements. This check adds a lexical boundary
where the source has no space between an operator and a comment.

## Source paths in both engines

- Formal and SQL readers select comment spans from lexer tokens. Layout
  alignment separately needs the same boundaries to keep translated comments
  out of the code anchors.
- Natural readers use note spans from sentence lines. Their quotation state
  prevents a note-looking line in a multiline literal from becoming a comment.
- Machine readers select comment spans directly from layout tokens, convert
  character positions to source offsets and remove delimiters. They also
  check that a block comment closes. Missing the token bypasses both steps.

These branches are in `js/src/translation/comment-language.js` and
`rust/src/comment_language.rs`. The shared layout readers in
`js/src/translation/layout.js` and `rust/src/layout.rs` previously consumed
`+/*` as one operator. In GNU assembly, translating English comments to
Russian left `.long 1+/* number */2` unchanged. The readers now stop the
operator before the grammar's next line or block comment opener. The result
is `.long 1+/* число */2` with both CRLF bytes intact. CIL input
`x =/* number` now reports an unterminated comment.

## Evidence and limits

The JS registry test places each distinct opener immediately after `+=`,
followed by Unicode text, the matching closer if applicable and CRLF. It
compares both token kinds and their complete source slices. Rocq's generic
marker repeats the block opener, so it counts once.

| Registry | Profiles | Delimiter checks |
| --- | ---: | ---: |
| Formal including scalar | 39 | 62 |
| Explicit editions | 19 | 31 |
| SQL | 1 | 2 |
| Machine | 7 | 11 |

All 106 lexical checks passed. These are scanner inputs, with no assumption
that each language accepts `+=` as syntax. The focused suite passed seven
tests, including the natural multiline literal and SQL query. All 13 layout
tests passed. The Rust regression covers JavaScript, SQL, GAS and CIL,
including the translation and error cases. Rust formatting passed. The Rust
test was not compiled or run in this check. Production-level coverage,
agreement and region mapping remain open.

```sh
node --test --test-isolation=none --test-name-pattern='registered comment|adjacent comment|machine strings|multiline natural|SQL query comments|nested block comments|Rocq strings' js/tests/comment-whitespace.test.js
node --test --test-isolation=none js/tests/layout.test.js
rustfmt --edition 2024 --check rust/src/layout.rs rust/tests/comment_whitespace.rs
```
