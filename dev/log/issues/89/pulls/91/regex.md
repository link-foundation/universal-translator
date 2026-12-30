# Regex validators across profiles

[Issue 97](issue-97.json) isolates the TypeScript lexer from a much larger
route. The [issue comment](issues-97-comments.json) and [PR request](issues-91-comments.json)
extend the validator to every language. The issue had [no children](issues-97-sub_issues.json).

## Reproduce the source failure

```sh
printf '%s\n' 'const pattern = /^[A-Za-z0-9_-]+$/u;' |
  node bin/universal-translator.js translate typescript elixir - --all-or-nothing
```

On the base commit the first caret was an unexpected character on line 1.
The same failure with TypeScript output ruled out the Elixir writer. The
scanner now distinguishes a literal at the start of an expression from
division and comments. It keeps the raw token and its span. Both readers
construct a `RegexLiteral` and translate the boolean operation via `RegexTest`.
Unsupported patterns such as `/a/g` retain the spelling and line in the error.

A second failure occurred after parsing. Given `const p = /^a$/;` followed
by `return p.exec(value);`, the Python writer removed the declaration but
kept the method call. The two engines now check the receiver before
removing a binding. The regression in `js/tests/regex-literals.test.js`
and `rust/tests/regex_literals.rs` expects the call, literal and call line
for a named method, the wrong argument count and an inline method.
It also checks that TypeScript can still print the original calls.
Returning a literal or a regex variable to Python or SQL previously lost
the pattern and location or produced a dangling global name. The paired
tests now require the original literal and the return line in the error.
The check distinguishes a test receiver from a value passed as its subject.

## Preserve the final newline distinction

The expected output is `pattern = ~r/\A[A-Za-z0-9_-]+\z/u`. JavaScript
[input boundary assertions](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Regular_expressions/Input_boundary_assertion)
apply to the whole input without multiline mode. In an
[Elixir regex](https://hexdocs.pm/elixir/Regex.html), a dollar anchor can
also match before a final newline. The [PCRE2 absolute anchors](https://www.pcre.org/current/doc/html/pcre2pattern.html)
preserve the requested distinction between `"abc"` and `"abc\n"`.

The supported grammar accepts one ASCII atom or positive character class,
optional anchors, a repetition and the optional Unicode flag. Stateful
matching, alternation, groups and arbitrary escapes are outside this subset.
Other targets can use a function over text. It counts matching runs and
applies the parsed bounds. The SQL query scans a hex blob so an embedded
NUL cannot hide a suffix. Casting text to a blob uses the database encoding.
In a UTF-16 database the old byte scan rejected `abc_X-7` and accepted
`䅁` (U+4141). The query now uses the encoding of `A` to locate the low
byte of each code unit and checks that the high byte is zero in UTF-16.
The reader checks the whole query before restoring a predicate.

## Acceptance checks

| Requirement | Reproduction and evidence |
| --- | --- |
| Strict literal and function translation | `bun test js/tests/regex*.test.js` and the paired Rust lexer and literal suites cover standalone bindings, local constants, module declarations in either order, inline tests and diagnostics. |
| Equivalent Elixir behavior | `bun experiments/issue-89/regex-elixir.mjs` checks the standalone literal, local and captured typed validators, a function returning the expression and four more ways to bind or inline it. Each accepts `"abc_X-7"` and rejects `""`, `"abc!"`, `"abc\n"` and `"é"`. |
| Portable behavior | `js/tests/regex-lowering.test.js` compares six patterns on 14 inputs in Python and SQLite with UTF-8, UTF-16LE and UTF-16BE databases, including embedded NULs and repetitions with upper bounds. It also checks mutable bindings across branches, shadowed names, helper collisions and a modified SQL predicate. |
| Every registered profile | `bun experiments/issue-89/regex-profiles.mjs` translates the standalone literal and both typed validators to every profile and executes the JavaScript readback against all five values. Use `UT_RUST=target/debug/universal-translator` to run the Rust CLI path. |
| Native execution | `bun experiments/issue-89/regex-native.mjs --target-group=other` and the groups `scala`, `kotlin` and `groovy-dotnet` select the 40 base targets and 19 explicit editions. Run `UT_RUST=target/debug/universal-translator bun experiments/issue-89/regex-native.mjs --all` for the Rust engine. SQLite, Elixir, Agda, Crystal, Kova, Blood and Rattle have separate checks. |

In [CI run 52191999947](https://github.com/link-foundation/universal-translator/actions/runs/52191999947), Scala and Kotlin shared a runner for 55 common
library programs each. The 110 checks took 444 seconds, exceeding the
378-second warning threshold. CI now gives each compiler its own runner
for both direct and common library translations, with the same 540-second
budget per step. Scala 2.9 still runs in `other` with its legacy JVM.
For local runs, `--target-group=scala-kotlin` and `--target-group=jvm-dotnet`
still select the combined groups.

The first standalone pass succeeded for 138 of 139 profiles. The translator
trace showed that Agda's reserved word `pattern` acquired a trailing
underscore, which produced an invalid trailing separator in an Agda name.
Both adapters now use a reversible `Value` suffix there. The JavaScript
engine passed both forms for 139 of 139 profiles after the change.
Readback alone cannot establish native behavior. The native checks cover
the listed toolchains and the validator, leaving other runtimes and the
full application unverified.

The edition check translates each version separately. An explicit default
uses its base runner. Older editions use the versioned runners, including
Scala 2.9 in the group that installs the legacy JVM. Put the bin directory
from `experiments/issue-57-session/install-legacy-runtimes.sh` on PATH.
The hosted Linux runners lack Swift 1. Both matrix runs and an explicit
`bun experiments/issue-89/regex-native.mjs swift@1` require a compiler
that reports Swift 1.x and fail if it is missing. The native job uploads the
translator first so independent Rosetta Code checks can still run. Only an explicit
`native` dispatch requires this job. Releases check translation independently.

## Kova and Blood

The [Kova 0.3.1 compiler](https://github.com/kovalang-org/kova/releases/tag/v0.3.1)
rejected fully qualified calls such as `std::utf8::count` and reported
untyped literals for the loop counter and the printed result.
[Blood 0.0.25](https://github.com/anomalyco/blood/releases/tag/v0.0.25)
reported the same type ambiguity, first at the interpolation and then at
the counter update. On each target the fix applies to numeric declarations
and literal fields in any string interpolation. Both readers retain the
numeric value and distinguish integer and real literals.

Run `bun experiments/issue-89/regex-compiled.mjs kova blood` with the two
compilers on PATH. Both compiled the JavaScript engine's translation and
printed 1, 0, 0, 0, 0 on separate lines. The paired priority workflow
runs `UT_RUST=target/debug/universal-translator bash scripts/check-regex-toolchains.sh`
to check both engines independently against those five answers.

## Agda

[The hosted check](https://github.com/link-foundation/universal-translator/actions/runs/52153438469/job/161269479655)
failed in Agda before invoking GHC. To reproduce, use Ubuntu's Agda 2.6.3
and standard library 1.7.3 as a non-root user and pass the system library
directory to Agda with `-i`. When Agda rejects a prebuilt interface it
tries to remove `IO/Primitive.agdai` in that read-only directory. The
validator now compiles its two library dependencies in the same temporary
directory as the generated program. The system library stays unchanged.

With those packages and GHC 9.4.7, `bun experiments/issue-89/regex-compiled.mjs agda`
compiled the JavaScript engine's output and checked all five results.
The compiler harness also records the end of compiler stdout on failure
so that Agda's source diagnostics appear in CI.

## Rattle

The translator emits the [Rust dialect of Rattle](https://github.com/ever-guild/rattle/blob/b49407d26f132d3c2dc5433d9f2c59a73d01c19c/rattle/tests/dialect/README.md).
The Rattle compiler selects this dialect for a `.rs` input. Selecting the
default dialect with a `.rt` extension failed at the string parameters.
The check uses the Rattle compiler and the seven library crates from its
release revision. With `RATTLE_LIBRARY` set to the absolute path of
`rattle/library`, run `bun experiments/issue-89/regex-compiled.mjs rattle`.
This exercises the generated program using `build --unproved`. It provides
no formal proof. A bounded x86-64 emulation attempt on ARM stopped with
SIGTRAP while building from library sources, so the workflow runs this
check directly on Linux x86-64.

## Distinct module bindings in Elixir

For `const p = /^a$/; function get() { return p; }`, the generated function
used to reference a name local to `main/0`. Elixir reported an undefined
function. The writer now copies the immutable regex into the function.
A parameter of the same name shadows the outer declaration. A reassigned
capture reports the pattern and use site.

For `const extra = /^a$/; function test(v: string) { return /^a$/.test(v); }`,
the writer used to drop `extra` because its text matched the inline receiver.
The reader now carries the original literal's source position through
capture substitution. The writer removes a declaration only when it can
identify the inlined binding and no references remain. The paired tests in
`js/tests/regex-literals.test.js` and `rust/tests/regex_literals.rs` exercise
both an inline receiver and two same-line declarations with equal patterns.
The JavaScript regression failed before the change. The native Elixir
probe in `experiments/issue-89/regex-elixir.mjs` exercises eight forms
against all five requested input strings.

## Immutable aliases

The local sequence `const first = pattern; const second = first;` used to
lose the regex binding in the reader. The writer then rejected a valid
`second.test(value)` at line 5. Both readers now follow the lexical binding.
Elixir retains the named regex. Targets that use predicates can eliminate
an immutable alias and substitute the literal at a test receiver. A use
such as `second.exec(value)` still reports the method, pattern and line 5.
The JavaScript and Rust literal tests exercise chained aliases in SQL,
Python and Elixir. The profile probe checks the five inputs with an
aliased receiver for every edition, and the Elixir probe now has nine
forms including that alias.

Calling the alias itself as `second(value)` also needs a diagnostic. The
member check used to return early for every name without a dot, leaving
a call to a removed alias in Python. Both readers now report the called
name, original pattern and line. Ordinary references remain valid.

The native runners translate local, captured and aliased validators as
complete programs. They run every distinct output once per edition. The
three forms produced identical output on 55 of the 59 native profiles in
the JavaScript engine. TypeScript and all three JavaScript profiles each
produced three distinct programs. SQLite also runs the aliased query
directly against all five inputs.
