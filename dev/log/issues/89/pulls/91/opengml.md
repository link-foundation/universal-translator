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

The last command checks all 535 selected pages. Each independently rendered source must produce the expected output and files in OpenGML and after translation to JavaScript. The supplemental digest binds the new inputs to the reference and revision. The native wrapper limits virtual memory to 192 MiB and stack space to 8 MiB. Set `UT_TRACE=1` for longer failure diagnostics. Use `--all` to probe the full set of 567 recipes, including unsupported ones.

The 32 remaining pages include missing character input, filesystem and radix operations, a closure, and four programs that exceeded the native run limits. These cases have no new GML source in the inventory. The results apply to the pinned headless interpreter. They do not establish compatibility with every GameMaker edition.
