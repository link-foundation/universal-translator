# H97.1 regex validation

[Issue 97](https://github.com/link-foundation/universal-translator/issues/97)
specifies the TypeScript and Elixir examples. The
[follow-up](https://github.com/link-foundation/universal-translator/issues/97#issuecomment-8124649186)
extends the requirement to every programming language.
[Merged PR 91](https://github.com/link-foundation/universal-translator/pull/91)
documents the [original failure and native checks](../../../89/pulls/91/regex.md).

## Recheck on 67730ee33

```sh
node --max-old-space-size=150 --test --test-concurrency=1 js/tests/regex-*.test.js
node --max-old-space-size=150 experiments/issue-89/regex-profiles.mjs
```

- [All 28 JavaScript tests passed](evidence/regex-tests.log.gz). The paired suites in
  `js/tests/regex-literals.test.js` and `rust/tests/regex_literals.rs`
  check strict TypeScript self-translation, Elixir output and reverse
  translation. The exact sigil uses `\A` and `\z` to reject a final newline.
  The function tests require `Regex.match?` and recover `.test(value)`.
  Diagnostics preserve the unsupported literal `/a/g` and line 2.
  Unsupported method calls also identify the regex and use site.
  The [earlier Rust log](evidence/163778576011.log.gz) records the literal
  suite at lines 18182–18210. This recheck ran JavaScript only.
- All 139 profiles passed. Output matched the [archived results](evidence/regex-profiles.gz)
  byte for byte. The probe executes JavaScript readbacks of the standalone
  pattern and local, captured and aliased validators. It accepts `"abc_X-7"`
  and rejects `""`, `"abc!"`, `"abc\n"` and `"é"`. It also executes SQL
  directly in SQLite with UTF-8 and both UTF-16 byte orders.
- The existing `node experiments/issue-89/regex-elixir.mjs` probe executes
  nine generated forms in Elixir with those same five strings, including
  direct comparison with the original JavaScript-compatible functions.
  [Elixir 1.14 passed all 45 checks](evidence/regex-elixir75.gz) on b79c4c366.

## Remaining native coverage

H97.1 remains open. The [native job on f5e9c8af5](evidence/163779463951.log.gz)
ran the JavaScript and Rust translators at lines 7466 and 7538.
Lines 7510 and 7586 identify the missing `swiftc-1` compiler in both runs.
Run `bun experiments/issue-89/regex-native.mjs swift@1` with Swift 1.x
on PATH, then repeat with `UT_RUST` pointing to the tested translator.
Readback cannot establish how that edition executes the emitted program.
