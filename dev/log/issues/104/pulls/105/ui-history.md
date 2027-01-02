# Saved variants and editor checks

The [archived discussions](history/threads.jsonl.gz) for issues
[6](https://github.com/link-foundation/universal-translator/issues/6),
[14](https://github.com/link-foundation/universal-translator/issues/14),
[69](https://github.com/link-foundation/universal-translator/issues/69)
and [99](https://github.com/link-foundation/universal-translator/issues/99)
have no issue comments. PR 7 asked for an inherited requirements review.
PR 15 and PR 70 record the previous deliveries. Issue 100 requested a
delivery check and PR 102 also covered issue 103. The
[screenshot index](history/screenshots.md#reproduction-targets) identifies
the original whitespace, mapping, resizing and selection examples.

## H6.2 · Reusing a standard

On the [previous bundle](standard-before.png) at `be30a532c`, save
Python as Spoken Python with `print.line` set to `say`. Select Spoken
Python in the closest version picker. Edit the spelling to `tell` and
save under the same name. Reload and choose Use. The picker returned
to Python and the JavaScript translation was blank.

The saved version now named itself as its parent. That appeared to work
until a fresh worker had to resolve the parent. The corresponding natural
language edit could also unregister the working profile before failing.
Replacing a parent moved it after its children in storage. Removing one
could leave both children and the active picker pointing at missing data.

The [saved standards module](../../../../../../js/src/live/saved-standards.js)
now computes edits relative to the original parent, preserves earlier
overrides, orders parents before children and rejects cycles before
registration. Descendants refresh in the editor. Remove dependent versions
before deleting their base. The demo reports this condition in the existing
status area. Removing a selected version restores the affected language
selectors without editing source text.

The [regression](../../../../../../js/tests/saved-variants.test.js)
uses the full Python vocabulary, unloads the version, reads storage again,
checks the picker and translates `tell("Hi")` to `console.log("Hi");`.
It also checks partial edits and dependent variants for Python 2 and
British English. Existing tests enumerate 65 semantic primes per base
natural language, exercise dictionaries and reload saved word standards.
The fix does not reconstruct lost edits in previously broken records.

### Production replay

The [updated build](https://github.com/link-foundation/universal-translator/actions/runs/53221781184)
at `e481e718e` passed the same Chromium replay. After reload the version
picker showed `python@spoken-python`. The [result](standard-after.png)
shows `tell("Hi")` translated to `console.log("Hi");` and output `Hi`.
Removing the selected version restored Python, removed the stored version
and preserved the source text.

## H14.1 and H99.2 · Editors

The focused checks cover concrete layout, whitespace in comments, source
and target ranges, implicit definitions, repeated names, folding boundaries
and scroll interpolation. The [browser observations](web.md) cover pane
sizes, selection contrast, switching during execution and local revalidation.
The [fragment replay](fragments.md) checks the demo corpus separately.
These results do not establish synchronized cursor movement, scrolling,
folding and selection for every random example in every language. The
existing browser scenarios `linksTheEditors` and `changesTheSettings` in
[translate.e2e.mjs](../../../../../../examples/universal-app/e2e/translate.e2e.mjs)
are relevant for a new bundle. Settings are accessible in the shared header.

## H69.1 · Navigation and publication

The [original deployment analysis](../../../69/pulls/70/README.md)
identified skipped jobs. The API reported [Pages deployment 8953989495](https://github.com/link-foundation/universal-translator/actions/runs/52712512523/job/163140278245)
successful for `033da977ed93fdedc5b1b61a682dc3cb6e4f1a68` on main.
The latest [release](https://github.com/link-foundation/universal-translator/releases/tag/v0.33.0)
was tagged v0.33.0 and still used a package-prefixed title. The earlier
PR artifact showed the matching version in its header. A deployment result
alone cannot verify the public site's current bytes or a future release.

Upstream marked [workspace controls](https://github.com/link-foundation/ui/issues/347),
[drawer labels](https://github.com/link-foundation/ui/issues/348) and
[skin composition](https://github.com/link-foundation/ui/issues/349)
completed. Retain the app's shared settings schema, component skin defaults
and protection against delayed theme changes. The existing browser scenario
`checksNavigationAndPreferences` exercises navigation, palette choices,
locales and the release link. No new all-skin browser sweep ran in this audit.

## Reproduction

Run from the root in Bash. The three groups passed 219, 184 and 40 tests,
respectively. The API queries are read-only and their results may change.

```sh
bun --smol test js/tests/{saved-variants,standards,universal-app-issue-12,universal-app-languages,language-versions,versions}.test.js
bun --smol test js/tests/{universal-app-editors,universal-app-regions,semantic-mapping,definition-mapping,comment-mapping,comment-whitespace,source-layout,layout,region-mapping,demo-editor}.test.js
bun --smol test js/tests/{universal-app,deploy-pages,status-gate-coverage}.test.js
for n in 347 348 349; do gh api repos/link-foundation/ui/issues/$n --jq '[.state,.state_reason]'; done
gh api repos/link-foundation/universal-translator/releases/latest --jq '[.tag_name,.name]'
gh api repos/link-foundation/universal-translator/deployments/8953989495/statuses --jq '.[0] | [.state,.log_url]'
```
