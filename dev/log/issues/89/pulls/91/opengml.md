# GameMaker Language checks

The [native job](https://github.com/link-foundation/universal-translator/actions/runs/52038439100) stopped inside the OpenGML installer at line 50045 of the downloaded run log. The worker fixture could not load the compiled system adapter. The loader stored the byte count from `fread` in a boolean and checked the endianness byte instead of the ELF class. The pinned headless patch now checks the complete read and byte 4. The worker and socket programs then produced the expected lines, including the UTF-8 reply.

Running independent Rosetta inputs exposed three more problems in the same pinned interpreter.

| Operation | Observed before | Expected |
| --- | --- | --- |
| `(48271 * 48271) % 2147483647` | 0 | 182605794 |
| `(-5000000001) div 10` | -214748364 | -500000000 |
| `0.0625 == (1 / 16)` | False | True |
| `4294967295 + byte_value` with an unsigned byte of 2 | -2147483647 | 4294967297 |

The decimal reader rounded each fractional place separately. The replacement converts the full token once. Whole real operands were narrowed to a signed 32-bit integer during remainder and division. Mixed integer and real addition, subtraction and multiplication also narrowed the real operand. The patched paths keep real precision. The installation script checks these cases and signed remainders before accepting a runner.

## Reproduce

Run from the repository root with the build prerequisites in `scripts/install-opengml.sh`.

```sh
runner_dir=$(mktemp -d)
bash scripts/install-opengml.sh "$runner_dir"
export OGM_RUNNER="$runner_dir/ogm"
export OGM="$PWD/experiments/issue-89/ogm-bounded.sh"
node experiments/issue-89/gml-inputs.mjs 1456 6131 8170 12953 13607
node experiments/issue-89/gml-inputs.mjs
```

The last command checks all 567 priority recipes. Each independently rendered source must produce the expected output and files in OpenGML and after translation to JavaScript. The supplemental digest binds the new inputs to the reference and revision. The native wrapper limits virtual memory to 192 MiB and stack space to 8 MiB. Set `UT_TRACE=1` for longer failure diagnostics.

Page 1917 exposed the lack of implicit captures in the pinned interpreter. The [independent composition example](../../../../../../examples/rosetta/priority/composition.gml) represents a callable by its sequence of operations. Composition copies the inner steps followed by the outer ones. Applying both orders to 4 and composing those two results as functions on 2 tests the order and the lifetime of the stored steps. Run `node experiments/issue-89/gml-inputs.mjs 1917` to reproduce. The results apply to the pinned headless interpreter. They do not establish compatibility with every GameMaker edition.

### Character input and integer conversion

Ten more scripts use character input and two use variable radices. The JavaScript and Rust standard input and integer literal suites now include GameMaker. Before the change the character and radix tests reported unsupported operations. The native test in `experiments/issue-57-session/opengml-headless.mjs` reads emoji, NUL, CR and LF and switches between character and line input on one stream. A separate stream lost already buffered bytes. The shared adapter returns individual octets as numbers.

The byte and index probes in `experiments/issue-89/opengml-bytes.gml` reproduce two more native differences. Negative arguments to `chr` returned NUL, so the adapter passes unsigned octets. Using an unsigned search index in the overflow guard narrowed the quotient for the largest portable integer. The parser now decodes ASCII digits with `ord`. Page 2221 checks the successful parse of 9007199254740991 and rejection of the next integer. All twelve scripts matched their observations in both runtimes.

### Files and directories

Before the adapter was added the standard input tests reported missing file append and filesystem bindings for GameMaker. The same tests now cover both engines. The shared library reuses the POSIX operations in `common_library.h` and checks the path lengths at the FFI boundary. The interpreter opens files in append mode. The native smoke test appends a two-byte scalar after an existing byte, renames the file, checks the sorted directory names and verifies the length before and after shortening it. Run `node experiments/issue-89/gml-inputs.mjs 252 326 475 476 477 478 479 7456 7796 7993 8068 8307 10192 10265 11404` for the fifteen added cases.

### Standalone array lifetime

OpenGML normally collects expired arrays between game frames. A standalone script has no such frames. After 20,000 array replacements the interpreter still held 20,002 arrays, and pages 2501 and 13007 ran out of memory. The headless runner now checks the heap at jumps, temporarily marking live stack values from every frame before collection. The same probe retained 3,620 arrays and returned 20042 in both runs. The installation check uses a bound so a different collection schedule can still pass.

Only the interpreter dispatch loop uses compiler optimization. Run `node experiments/issue-89/gml-inputs.mjs 2501 10060 12373 13007` to check the two allocation failures and two previously slow loops. All four ran within the original memory and time limits.
