# H8.1 Russian comparisons and translation defaults

[Issue 8](../../../../../../docs/case-studies/issue-8/data/issue.json) supplied
two Russian conditions and requested automatic source detection in the UI,
partial translation by default, an optional strict mode and editable rules at
each stage. The [issue comments](../../../../../../docs/case-studies/issue-8/data/issue-comments.json)
are empty. The [closing record](history/merges.jsonl) identifies PR 9.
The Rosetta dataset request is tracked separately under H8.2.

## Reproduction

Run these checks from the repository root. [All 54 tests passed](evidence/russian-audit-tests.gz).

```sh
node --max-old-space-size=130 --test --test-concurrency=1 \
  js/tests/issue-8.test.js js/tests/issue-99-russian.test.js \
  js/tests/rules-notation.test.js js/tests/universal-app.test.js
```

- The [new regression](../../../../../../js/tests/issue-99-russian.test.js)
  passes all 14 inclusive forms from the [Russian grammar](../../../../../../data/natural/russian.lino)
  through the app worker's translation function. Each detects Russian and
  produces the expected Python `<=` or `>=` with a `pass` body. This includes
  both issue examples, agreement variants, negated comparisons and symbols.
- The [app initial state](../../../../../../examples/universal-app/src/App.js#L668)
  sets `from: 'auto'`, `fragment: true` and `allOrNothing: false`. With
  those settings the worker translates the first and third lines, retains
  `Летать к луне.` as a comment beside its line 2 diagnostic and reports
  two-thirds coverage. Strict mode returns an error without output.
  [Issue 8 tests](../../../../../../js/tests/issue-8.test.js) also cover CLI
  and server defaults for partial translation.
- A single translation uses a source rewrite and a new comparison template.
  The identifier then changes at each stage through `parsed`, `generalized`,
  `names`, `adapted` and `output`, ending at `if count >= 1:`. The original
  sentence fails without these custom rules.

## Scope

The [existing browser run](evidence/trans-e2e3.gz) covers the
[visual editor and error list](../../../../../../examples/universal-app/e2e/translate.e2e.mjs#L197).
That test explicitly selects auto detection. The startup default above was
checked in source. This audit did not rerun a browser or the
[Rust suite](../../../../../../rust/tests/issue_8.rs). The extended 14-form
matrix and seven-stage chain have matching Rust regressions for CI.
Only the JavaScript results are verified locally.
