# H97.1 native execution and typed readback

[Issue 97](https://github.com/link-foundation/universal-translator/issues/97)
requests strict TypeScript to Elixir translation of the ASCII validator.
[The maintainer's follow-up](https://github.com/link-foundation/universal-translator/issues/97#issuecomment-8124649186)
extends the request to all programming languages. Both are in the archived
discussion. See [the earlier run](regex.md) for the original profile counts.

## Reproduced failures

* A function that called `Regex.match?` came back from Elixir with
  `valid(value: number)`. Runtime checks missed that wrong annotation.
  An isolated direct regex subject now supplies a string constraint if
  neither a caller nor a declaration specifies its type.
* A numeric argument such as `pattern.test(42)` generated a failing
  `Regex.match?(pattern, 42)`. The portable character predicate also
  requires text. Both engines now diagnose known numeric, boolean, array
  and regex operands with the literal and test line. An explicit numeric
  annotation and a numeric call site are tested separately.
* A computed member such as `alias["test"](value)` produced a generic
  target error. Its diagnostic now includes the pattern and line of use.

JavaScript and TypeScript retain their own regex operations. The new
checks do not implement implicit string conversion or general dynamic
dispatch. They depend on the known pattern and subject types. The
portable grammar is still limited to one ASCII atom or class, optional
absolute anchors, supported repetition bounds and an optional Unicode flag.

## Results

The strict CLI reproduced the exact standalone TypeScript declaration and
emitted `pattern = ~r/\A[A-Za-z0-9_-]+\z/u` for Elixir. The same CLI
identified `/a/g` on line 2 and the numeric subject on line 3.

All 31 JavaScript regex tests passed. Elixir 1.14 with OTP 25 executed
nine forms against the five requested inputs. The additional four-form
probe compared Node 26 TypeScript execution, TypeScript self-readback,
Elixir to TypeScript readback and native Elixir. Only `"abc_X-7"` matched.
The other inputs were `""`, `"abc!"`, `"abc\\n"` (a final newline) and
`"é"`. Node strips annotations. The probe separately asserts the recovered
string parameter and boolean return type.

All 139 profiles passed the previous readback matrix, including direct
SQLite execution. The inline matrix passed 404 inputs each for 47 languages
across 66 profiles. All 66 reported the invalid literal on line 2, and
the 62 profiles that lower regex operations rejected the computed member,
numeric subject and unsupported method on line 4. These matrix results
use JavaScript readback. No native execution for every target is claimed.
ESLint and Prettier passed. The later [Rust run](evidence/164873742070.log.gz)
at `d53a7fdf2` confirms the string annotation on line 18688 and the
computed property and subject diagnostics on line 18706. All 22 tests
in that suite passed on line 18708. A native Swift 1 compiler remains
unavailable for that edition.

## Reproduction

Run from the repository root with Node 26, Bun, Elixir, and Python 3
available. The 139-profile check was split into batches of 20.

```sh
export ERL_FLAGS='+S 1:1 +A 1'
bun --smol test js/tests/regex-*.test.js
bun --smol experiments/issue-104/regex-elixir.mjs
bun --smol experiments/issue-89/regex-elixir.mjs
bun --smol experiments/issue-104/probe-regex.mjs
bun --smol -e "import {createTranslator} from './js/src/index.js'; import {translationProfiles} from './scripts/parity/profiles.mjs'; console.log(translationProfiles(createTranslator()).join(' '));" | xargs -n 20 bun --smol experiments/issue-89/regex-profiles.mjs
```
