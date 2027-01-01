# Universal Example App

This example is the translator's web demo. It lists every programming and
natural language, reads a statement, a function or a whole program in the
source language and translates the parts it can read. A missing operand
can remain empty, and a damaged statement can appear as a comment while
its surrounding loop and branches still translate. The same build output is used for
GitHub Pages, Electron desktop packages, and Capacitor mobile projects.

```bash
npm run example:web:build
npm --prefix examples/universal-app run preview -- --port 4173 &
node examples/universal-app/e2e/translate.e2e.mjs http://127.0.0.1:4173/ web-demo.png
```

![Universal example app preview](../../docs/screenshots/example-app/example-app.png)

> The preview image above is regenerated automatically on every push to `main`
> by the `preview-regen` job in `.github/workflows/example-app.yml`. Run it
> locally with `npm run example:web:preview-images`.

## Navigation and appearance

Use the arrow keys, Home and End to switch between Translate, Rules, Simplify,
Standards and Docs while a tab has focus. The header offers skin, color scheme and
interface language on every tab. Settings also includes contrast, motion,
text size, editor and wrapping. Preferences persist in the browser.
The header and footer show the build version and link to its GitHub release.
On Pages, the demo caches fingerprinted assets for that version under its
own URL scope. The browser still checks the HTML on each visit. If storage
is unavailable, assets load from the network.

In Translate, the pane beside Output opens in **Meta language** mode.
Choose **Source** or **Translation** to inspect either side. **Generalized**
shows the operations shared across languages. **Specialized** shows how
the selected language expresses them. The compact view groups functions, including main, and shows
relative layout references and deviations from the observed style. Fold
layout at its heading, even when a quoted comment spans several lines.
The full concrete syntax remains available through the translator API. Switching forms leaves the editors and execution results unchanged.

On the **Rules** tab, `parsed` matches specialized source nodes and
`generalized` matches shared nodes. Both use the source language filter.
`adapted` matches specialized target nodes and uses the target language
filter. Choose a concept such as `Call`, then a word field such as `callee`.
The editor suggests fields from the ontology. These three stages replace
only exact, nonempty field values. Regex remains available for source and
output text.

To try all three stages, paste the [sample rules](../rules/meta-stages.lino)
into the text editor and choose **Apply**. Applying a valid rule set replaces
the current rules, so copy any existing rules first. Translating JavaScript
`say("greeting");` to Python now gives `print("hi", end="")`.

The interface is available in all 31 base natural languages. Translation
modes, version labels and example notes follow the selected interface
language. Changing the interface keeps the current source and translation. The
language picker shows each natural language in its own script alongside its
localized name. Browsers without `Intl.DisplayNames` use the catalog name.
Arabic, Hebrew, Persian and Urdu labels read right to left while code and
the source-to-target line map keep their orientation.

The app embeds every `src/locales/*.lino` file. The selector uses the base
language registry, native labels and the same language codes as the picker.
For each new base language, add a complete catalog in that folder. Include
each new message in every locale with the same placeholders. The new
catalogs are automated drafts awaiting native-speaker review.
Check the catalogs with `node --test examples/universal-app/e2e/interface.mjs`
from the repository root.

## Editors

Edit either pane. Changing one language translates the opposite text into
that language. Clearing either pane clears both. In automatic mode the last
detected left language is used when translating back from the right, with
JavaScript as the initial default. Select JavaScript in the heading
`// Leap year in JavaScript` to highlight Perl in `# Leap year in Perl`.

Phones start with native textareas. Wider screens start with
[Monaco](https://microsoft.github.io/monaco-editor/). Change Text editor in
Settings on either device. Monaco uses its textarea input path and a narrower
gutter on touch screens. Its [upstream FAQ](https://github.com/microsoft/monaco-editor#faq)
lists mobile browsers as unsupported, so the native option remains available
for keyboards and touch gestures that behave differently. Both editors use
the same highlighting rules. Monaco can fold brackets, indented blocks and
runs of comments even without a language-specific grammar.

Word wrap starts on. Turn off Wrap long lines below the editors to scroll
sideways within a pane. On tablets and desktops drag the handle between rows
vertically to set pane heights. In two columns, drag sideways to set the
split. With the handle focused, use the arrow keys to resize and Home to
reset. Double-clicking also resets the panes.

The editors are linked through the `lineMap` of the translation, which says
which source lines became which target lines:

- matching lines have the same background colour on both sides, and a strip
  between the editors joins them, as in diff tools and Compiler Explorer;
- the group under the cursor is highlighted in both editors;
- a selection, the cursor or a folded region on one side is shown on the
  other side too;
- scrolling one editor scrolls the other to the matching lines, and longer
  and shorter parts scroll in proportion.

Under each language picker are the natural languages of the comments and
identifiers. The source side's default is found from the text; on the
target side the default keeps the source's. The options used less often
(the mode, fragments, all-or-nothing, word wrap) are
below the editors. Choose where opening braces go and indent by
1 to 16 spaces or a tab where the target format allows it. Choose
camelCase, PascalCase, Ada_Case, snake_case or SCREAMING_SNAKE_CASE
independently for functions and variables. The browser remembers the
chosen styles across sessions. Leave an option blank for the default.

![Braces on lines of their own and a two-space indent](../../docs/case-studies/issue-14/screenshots/app-style.png)

![The linked editors](../../docs/case-studies/issue-14/screenshots/app-mapping.png)

## Random examples

Choose Program, Function, Statement or Expression. The demo looks for a
self-contained example from [the sample programs](../programs/), keeping
the destination fixed on each target page. It shows both texts as soon
as they translate and compile, then checks them in isolated workers.
The execution indicator starts when the worker reports that it is running. Meta and WebAssembly check WebAssembly execution.
JavaScript checks JavaScript execution. Both sides must finish successfully
with the same output. Functions and expressions may produce no console text.
The WebAssembly examples that read input get sample arguments, standard input
or private files. File writes appear in Output. Editing the code detaches
these inputs. The worker has no access to your files.

A fragment can depend on a surrounding declaration. Machine targets require
whole programs. When a selected part needs its surroundings, the demo can
show a Rust function with the missing inputs as parameters and include
the functions it calls. For a conditional return, the extra `fallthrough`
parameter supplies the result on paths that continue. Collection examples
keep earlier writes and removals. You can call the function from `main` with
your own values. The demo leaves it uncalled, as it does for other function
definitions.

If a draw cannot run,
the demo tries another, then falls back to a small addition example. Editing
the text or choosing another example cancels a pending draw. If custom rules
or runtime limits prevent even the fallback, the demo restores your original text.
The same applies if the browser blocks execution workers. Check that the
app can load its worker files if you repeatedly see “No example was found”.

To replay the [browser checks](../../dev/log/issues/89/pulls/91/demo.md),
open `/?seed=7`, select WebAssembly, and click each example button in order.
Wait for each result before the next click. Try `/to/wat/?seed=7` to keep
the destination fixed. The seed controls the draw order. Changes to the
backend, available translations or execution limits can change which draw
succeeds. The [worker tests](e2e/examples.mjs) run all four fallback kinds
on every target page.

Routine browser tests and screenshot builds use `VITE_UT_TRANSLATION_ONLY=1`
to translate both panes without starting execution workers. The published
app keeps execution enabled. To run the worker and browser execution checks
once, choose **Example app** in GitHub Actions, select **Run workflow**, and
enable `execute_examples`.

## Execution and inspection

The lower left pane shows an indented Links Notation tree for the selected
side. The lower right shows the results of running both programs. Identical
results appear once. Try typing `print(6 * 7)` in a Python pane.

Meta tries WebAssembly first and falls back to JavaScript. Choosing a backend
explicitly shows its generated code and runs it again. The last output stays
visible during a rerun. Change the timeout in seconds to adjust the default
ten-second limit per translation or program. Incomplete programs can still
be inspected when they cannot run.

The preview supports console output, a limited Canvas 2D context and SVG
printed as an image. Try the following in a JavaScript pane.

```js
const pen = canvas.getContext('2d');
pen.fillStyle = 'teal';
pen.fillRect(20, 20, 100, 50);
```

JavaScript runs inside QuickJS with a limited drawing interface. Programs
cannot access the page, filesystem or network. Open the app with `?debug`
to log translations and runtime timings to the browser console. This can
include your source text and is disabled by default.

## Query simplification

Simplify keeps separate SQL and GraphQL drafts. It compacts query text and
removes selected SQL Boolean identities while protecting quoted values.
Review the result before using it. The tool does not contact a database or
a GraphQL endpoint.

## Local Setup

```bash
npm ci
npm install --prefix examples/universal-app
```

## Web

```bash
npm run example:web:dev
npm run example:web:build
npm run example:web:preview
```

The Vite config uses `./` as the default asset base so the bundle also works
when loaded by Electron or copied into Capacitor. In GitHub Pages CI,
`GITHUB_PAGES=true` switches the base path to `/<repository>/`.

## Desktop

```bash
npm run example:desktop:package
npm run example:desktop:make
```

`desktop:package` creates a local Electron package under
`examples/universal-app/out`. `desktop:make` creates distributable artifacts
for the current platform. The GitHub Pages UI links to the latest GitHub
release so users can download desktop packages once release artifacts are
published.

## Mobile

Capacitor native projects are generated by downstream applications when they
are ready to customize app identifiers, icons, signing, and store metadata.

Android:

```bash
npm --prefix examples/universal-app run mobile:android:add
npm run example:mobile:sync
npm --prefix examples/universal-app run mobile:android:run
```

iOS:

```bash
npm --prefix examples/universal-app run mobile:ios:add
npm run example:mobile:sync
npm --prefix examples/universal-app run mobile:ios:run
```

You can test locally without an Apple Developer Program account by running the
iOS app in an Xcode simulator. Physical iOS devices and App Store/TestFlight
submission require Apple signing credentials. Android emulator or physical
device testing does not require a Google Play Console account, while Play Store
submission requires the normal Google Play signing and service account setup.

Set the repository variable `EXAMPLE_APP_ENABLE_ANDROID_BUILD=true` to
enable the Android CI build. The hosted desktop job packages the Ubuntu
app. Use the local Xcode steps above to build the iOS app.

## Dedicated language pages

Open **Docs** to browse the target pages. For example, share
[Translate to Blood](https://link-foundation.github.io/universal-translator/to/blood/),
[Translate to Kova](https://link-foundation.github.io/universal-translator/to/kova/)
or [Translate to Rust](https://link-foundation.github.io/universal-translator/to/rust/).
The right language stays fixed when you edit either side or choose an example.
Follow the app name to return to the unlocked translator.

The web build generates one directory per picker entry under `dist/to/`
with a canonical URL, social metadata and JSON-LD. Before JavaScript loads,
the page shows the same source, translation, typed meta language and expected
output. Programming languages and machine targets use local artwork and a
matching accent across the header, controls and workspace. Natural languages
use their own name from the language catalog alongside a two-letter mark and
a stable accent independent of regional flags.
`dist/sitemap.xml` lists the pages. GitHub Pages derives the public base URL
from the repository. Set `VITE_SITE_URL` to an absolute URL ending in a slash
to override it on another host. Language marks ship locally with
[source notices](public/brands/NOTICE.txt). The
[artwork refresh script](../../experiments/issue-81/fetch-brands.py) lists the
upstream URL for each file, including the official Blood and Kova favicons.
JVM bytecode shares the Java mark. After adding a target, run
`node --test js/tests/universal-app-targets.test.js` from the repository root
to check the generated pages, asset coverage and metadata.
