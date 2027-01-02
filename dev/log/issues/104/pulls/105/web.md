# Browser replay for H99.2

I downloaded the `universal-example-web` artifact from [the PR build
at 0279c137c](https://github.com/link-foundation/universal-translator/actions/runs/53216514339).
I served the extracted directory on the loopback interface and checked
the production bundle with Chromium through Playwright. The header linked
to v0.33.0, matching the unversioned checkout. This artifact predates
the fragment changes and does not establish the published version.

| Browser check | Observed result |
| --- | --- |
| [Desktop](desktop.png), 1920 × 1080 | Source, translation, meta and output each measured 899 × 310 CSS pixels. The displayed Python produced Hello World. |
| [Narrow window](mobile.png), 430 × 932 | The four panes stacked at 386.8125 × 414. The page width stayed at 430. |
| Drag at 1280 × 900 | Equal 579 × 250 panes became 468 and 690 pixels wide in both rows. No change in height or document width. |
| [Select part of a name](selection.png) | Both editors highlighted the last three letters of the second occurrence of `second`. The other occurrence and the unselected prefix shared a softer background. |
| Switch while executing | With the execution worker held before its first reply, the Program button stayed enabled and new source appeared while execution was busy. Repeated with seed 7 using the new [browser regression](../../../../../../examples/universal-app/e2e/recompute.e2e.mjs). |
| Reload the same bundle | Of 75 resource timing entries, 4 transferred fewer than 400 bytes on first load and all 75 did on reload. The local server logged HTTP 304 responses. These measurements establish local revalidation only. |

To reproduce the selection, enter the JavaScript below with Python on
the right. Select the last `ond`. In both panes the exact text used
white on RGB(23, 67, 165), contrast 8.81. The context used RGB(18, 54, 89)
on RGB(180, 222, 249), contrast 8.69. The backgrounds differed by 6.19.
The [selection test](../../../../../../examples/universal-app/e2e/selection.e2e.mjs)
uses computed colors and checks contrast in each pane.

```js
const first = 1; console.log(first); const second = 2; console.log(second);
```

[All 40 JavaScript demos and their fragments](fragments.md) have separate
automated checks. These browser observations cover one browser and default
theme. They leave other editor profiles, all languages and the live Pages
cache policy unverified.
