# Random examples and the interface

## Reproduction

Open the app with `?seed=7`, choose WebAssembly in the inspection pane, then
press Program, Function, Statement and Expression in order. Wait for the
output to settle between clicks. On the original implementation the last
draw took an operand out of the primality test, translated it from Italian
to C and tried to execute it without a declaration. The browser reported
`wasm: "divisor" is used before it is declared`.

[Original browser result](demo-before.png) · [WebAssembly replay](demo-wasm.png) · [Automatic backend](demo-after.png)

The draw used to accept the first successful forward translation. The output
panel independently parses and executes **both** texts. This exposed several
ways to accept a broken pair.

- A well-formed fragment can refer to a declaration outside the selection.
- An emitted fragment can be unreadable as standalone code. For example,
  the Bash addition fallback emitted `1 + 1` without an arithmetic context.
- Writing whole programs through the fragment path dropped imports for
  operations such as `readLine`. Even when a program compiled, the worker
  needed an input fixture to run it.
- Compilation cannot guarantee matching output or even successful execution.
  A trap can occur at runtime.

## Selection and execution

The sampler writes programs through the whole-program path and reads both
texts back. It checks WebAssembly emission for both, then runs each in the
existing bounded worker sandbox. Meta and WebAssembly require successful
WebAssembly execution. Explicit JavaScript requires successful JavaScript
execution. The two runs must agree on console output, images and any files
written before the editors change. The output panel reuses those results
when the texts, languages, backend and time limit match. Edits and newer
clicks cancel a pending run. A successful run without console output displays
a localized completion message.

At most 40 translation draws and three executable draws precede the portable
addition fallback. The fallback honors the locked target and goes through the
same checks. If custom rules, a worker failure or a very short time limit also
prevent the fallback, the app preserves the input and reports that no example
was available. This check covers a specific draw and its active settings.
It does not prove that all arbitrary fragments or later edits are executable.
Two runs with the same output can still have different semantics.

## Evidence

The focused Node run passed 238 tests in 17 suites. From the repository root
with both npm installs present, run the following in Bash.

```sh
node --test --test-concurrency=1 js/tests/{demo-fragments,universal-app*}.test.js examples/universal-app/e2e/{interface,examples,execution.e2e}.mjs
```

- All four fallback kinds executed successfully on all 78 locked destinations
  (47 programming and machine targets and 31 natural languages). The test
  enumerates the live picker entries. This was a worker-runtime matrix of
  312 pairs, independent of the browser replay.
- The runtime checks cover cancellation, mismatches, trapped execution and
  the selected backend. All four programs requiring arguments, standard input
  or files ran against private fixtures on both sides. A browser draw with
  `?seed=48619` showed the contents copied into [output.txt](demo-file.png).
- Chromium via Playwright against the Vite development server exercised the
  four controls on the main page and the locked `/to/wat/` page. With the
  backend explicitly checked after each click on the main page, Program
  printed Ackermann values, Function completed without output, Statement
  printed `Hello World!` and Expression completed without output. The exact
  draw sequence can change as supported translations and tasks change.
- Switching between the initial ten interface languages in Chromium preserved four
  example buttons, three translation modes and a successful output. Hebrew
  used [right-to-left controls and left-to-right code](demo-hebrew.png).
  The other nine interfaces used left-to-right controls.
- The catalog tests compare all 196 keys and their placeholders in each
  language before fallback. They check literal UI lookups, dynamic example
  and mode names, settings messages and locale selection. The focused run
  of `node --test examples/universal-app/e2e/interface.mjs` passed 35 tests
  after expanding the interface to all 31 base natural languages. Tests
  verify that each interface exposes every native name in its settings and
  that Arabic, Hebrew, Persian and Urdu activate right-to-left layout.

## Chromium replay with 31 interfaces

Playwright exercised the Vite development server with the plain editor,
`?seed=7` and the same four clicks in order. Each row had four nonempty
source and target pairs, one shared result per pair, and no execution
warning, translation error or untranslated section. The status line
confirmed the execution backend. The table lists the tasks drawn in this
run. The selected backend and available translations affect which draws pass.

| Page       | Selection   | Runtime     | Program                     | Function           | Statement                   | Expression                  |
| ---------- | ----------- | ----------- | --------------------------- | ------------------ | --------------------------- | --------------------------- |
| Main       | Meta        | WebAssembly | primality-by-trial-division | perfect-numbers    | string-length               | hello-world                 |
| Main       | WebAssembly | WebAssembly | ackermann-function          | towers-of-hanoi    | hello-world                 | sum-digits-of-an-integer    |
| Main       | JavaScript  | JavaScript  | towers-of-hanoi             | ackermann-function | sum-and-product-of-an-array | string-comparison           |
| `/to/wat/` | WebAssembly | WebAssembly | ackermann-function          | factorial          | fibonacci-sequence          | primality-by-trial-division |

A development server reload during concurrent source edits interrupted the
first locked-page attempt. Repeating all four clicks kept `wat` selected
throughout. Then Playwright blocked requests for `execution-worker.js` and
clicked Program. After four blocked requests the app reported “No example
was found; try again” and retained the previous source text.

On the main page after the WebAssembly Expression draw, Playwright selected
every explicit language in the header, returning to English last. All 31
selections matched the document language and expected direction, kept
three modes and four example buttons, and showed the localized Expression
label in the note. The output remained successful and the translated text
retained its length. No selection caused horizontal page overflow at the
tested viewport. This checks one browser layout and one successful example
across languages. It does not exhaust every task, device or target.

## Translation review

Japanese, Portuguese and Hebrew joined the original seven interfaces first.
The remaining 21 catalogs were drafted from the same message inventory.
All 24 new catalogs are automated drafts requiring native-speaker review,
particularly for programming terminology, plurals and text length in the
controls. Key and placeholder checks cannot assess translation quality.
