# H12.2 · Links Notation defaults

[Issue 12](https://github.com/link-foundation/universal-translator/issues/12)
asked for indented Links Notation and unique definitions. The
[archive](history/threads.jsonl.gz) has no issue comments and three status
or execution messages on [PR 13](https://github.com/link-foundation/universal-translator/pull/13).
The [original audit](../../../../../../docs/case-studies/issue-12/README.md)
lists the older gaps under B and P identifiers.

## What persists

In `examples/universal-app/src`, `App.js` writes rules through `formatRules`
and `settings.js` uses the UI settings schema and `toLino`. The separate
`style-options.js` still wrote JSON for indent, brace placement and the
two naming conventions. It now writes one named value per chosen option,
reads old JSON and ignores values outside the offered choices. Saving a
legacy selection migrates it without copying the source program.

In `js/src/live/saved-standards.js`, standard IDs and word-standard
language keys must be unique within their document. The reader previously
accepted duplicate definitions and silently replaced fields. The new checks
reject duplicate IDs, even with different quoting, and repeated fields
within a single record. Separate records can both contain `kind`, `label`
and `source` relations. Invalid stored documents use the existing empty
fallback. This does not recover damaged entries. An old JSON object in
place of the expected array also falls back safely.

Run from the root with Bash. The first group passed 65 tests and the
second passed 396. The first includes graph resolution, repeated anonymous
relations, rule round trips, multiline standards, older grouped records,
style migration and a word-standard save and reload.

```sh
bun --smol test js/tests/{universal-app,universal-app-issue-12,link-definitions,rules-notation,standards}.test.js
bun --smol test js/tests/{ranking,real-numbers,source-layout,language-versions,arrow-functions,hello-world-collection,comments}.test.js
for n in 292 293; do gh api repos/link-foundation/ui/issues/$n --jq '[.state,.state_reason,.title]'; done
```

## Inherited gaps

The second group covers real numbers (B2), comment handling (P2),
source layout (P3), editions (P4), probabilistic ranking (P6), the
cached Hello World Collection (P12) and JavaScript arrows. These are
selected examples. They do not establish arbitrary comment quality,
lossless layout in every grammar or general JavaScript class support.
For P1 the [Russian comparison audit](../../../99/pulls/102/russian-audit.md)
covers the reported Russian examples. Other languages and word orders
remain outside that evidence. P7 still has [missing Rosetta tasks](rosetta-growth.md).
P8 now has seven stages in `js/src/translation/rules-notation.js`, including
parsed, generalized and adapted.

Source inspection shows that `bin/universal-translator.js` offers a bundled
grammar engine with an environment override (B3). Rust has cached Wikidata
lookup without live fetching in `rust/src/natural/standards.rs` (P5).
`rust/src/main.rs` includes serve and standards, with Node.js required for
standards (P10). No Rust build was part of this check.

The upstream API reported both [theme file loading](https://github.com/link-foundation/ui/issues/292)
and [dark palette specificity](https://github.com/link-foundation/ui/issues/293)
closed as completed. The demo retains its local theme bundle for desktop
file loading in `vite.config.js` and `src/theme-files.js`. Its own palette
is scoped by theme in `src/styles.css`. See the [prior UI exercise](../../../99/pulls/102/README.md#random-actions-and-pane-alignment).

## Browser migration

I loaded the [production artifact at be30a532c](https://github.com/link-foundation/universal-translator/actions/runs/53219351919)
in Chromium over loopback using Playwright. I set `universal-translator.style`
to `{"indent":"4","braces":"next-line"}` in local storage and reloaded.
Both controls restored their values and the app migrated the key to
`braces: next-line` and `indent: 4` on separate lines. I chose same-line
braces and tab indentation and reloaded again. The saved Links Notation
and both selectors retained the new choices. These checks cover the
persistence change. The broader UI and translation gaps remain tracked.
