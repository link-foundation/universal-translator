# Native Agda verification

The scalar writer remains the path for hello-world and fizz-buzz. More complex programs use typed Agda equations over IO.Primitive. Each function receives actions for its arguments and establishes local cells. A block returns a Maybe result to distinguish fallthrough from early return. Object construction initializes fields and builds method closures that receive the actual receiver. Methods accept integer arguments and operate on integer fields. This subset supports neither arbitrary object graphs nor a termination proof for general recursive programs. Recursive equations use NON_TERMINATING.

The shared library in data/runtime/agda-equations.json supplies Agda definitions and GHC bindings. TCP uses Haskell network and workers use forkIO. The readers parse the generated applications, lambda bindings and equations, and require the library prelude to match. The fixture in rust/tests/fixtures/agda-actions.json contains the expected bodies for 46 examples. The fixture is only used in tests.

I translated all 46 fixture sources with JavaScript, checked equivalence after reading the Agda, and compiled each translation as Main.agda with the Agda standard library on the include path. I used the following two steps with GHC 9.4.7 to avoid optimization overhead.

```sh
agda -i "$AGDA_STDLIB/src" -i . --compile --ghc-dont-call-ghc Main.agda
ghc -O0 -j1 -o Main -i. -main-is MAlonzo.Code.Main MAlonzo/Code/Main.hs --make
```

Standard output matched the JavaScript and Python originals byte for byte on all 46. I used arguments cat and dog, stdin test followed by a newline and input.txt containing hé with CRLF followed by okay and LF. The file copy also matched input.txt byte for byte. The loopback socket example returned hé and okay and the two workers returned 42 and 22.

I also compiled and compared the two original scalar translations, hello-world and fizz-buzz. All 48 matched. Building the standard library for fizz-buzz required increasing the Agda heap limit from 384 to 670 MiB in this environment.

## Character and line input

Run `bun experiments/issue-89/agda-character-input.mjs` with Agda, the
standard library and GHC. Set `UT_RUST` to the Rust executable to repeat
with the second translator. The shared input cases also run through
`bun experiments/issue-57-session/character-input.mjs - lean,rocq`.

A translated character read followed by a line read on `é\r\n` returned
`é` and a carriage return in the Agda executable. The console library
stripped only the newline and raised an exception when reading past EOF.
The new binding reads the same stream one scalar at a time, removes CR
only before LF, and returns an empty string at EOF. Both readers still
accept the older library. The compiled JavaScript translations for all
three targets passed four cases, including multibyte input that crosses
a 4096-byte buffer boundary. The ten independent character input recipes
also passed JavaScript readback and execution for each target.
