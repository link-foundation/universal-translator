# H57.1 machine inputs with real arithmetic

The 25 recipes below failed at `multiply`. Their display code scales a
binary64 array element by a million. Integer multiplication already worked.
The independent renderers now carry real values through array storage,
calls, arithmetic and comparisons. Mixed integer and real operands still
require conversion before rendering.

Run the native and JavaScript observation checks separately on a host with
the relevant toolchain. For JavaScript readback alone, prefix the command
inside the loop with `UT_TRANSLATION_ONLY=1`.

```sh
pages="2257 2262 3849 5466 5873 6760 6783 7300 8193 8946 10095 10646 10743 11801 12274 12288 12451 13030 13592 18204 18212 18335 18723 18733 18874"
for profile in arm64 llvm nasm gas jvm cil
do
  node --max-old-space-size=192 experiments/issue-89/priority-inputs.mjs "$profile" $pages
done
```

All 150 inputs passed JavaScript readback and native observations. The
AArch64 linker initially rejected x86 objects. I reran those two profiles
with the [cross runner](../../../../../../experiments/issue-89/x86-native.mjs),
QEMU 10.0.13, Clang and LLD against the x86-64 Debian glibc 2.41 sysroot.
The development package also needs the Linux UAPI headers, including
the architecture-specific symlink targets. The JVM used Jasmin 2.5.0
and CUP. CIL used the .NET 8.0.0 IL assembler for ARM64 and .NET 10.0.15.

| Input | Observation log |
| --- | --- |
| ARM64 | [25/25](evidence/machine104-arm.log.gz) |
| LLVM | [25/25](evidence/machine104-llvm.log.gz) |
| NASM | [25/25](evidence/machine-nasm.log.gz) |
| GAS | [25/25](evidence/machine-gas.log.gz) |
| JVM | [25/25](evidence/machine-jvm.log.gz) |
| CIL | [25/25](evidence/machine-cil.log.gz) |

The focused test in `js/tests/rosetta-priority-inputs.test.js` checks pages
2257 and 13030 across all six profiles. A byte comparison with the previous
renderers found no changes to the 541 reviewed pages across those profiles.
The shared reviewed list now contains 566 pages. Rust readback of these
additions still requires independent verification.

## Assembled inputs

Native JVM execution succeeded before binary readback did. The [class
reader](evidence/check-binary-25.log.gz) stopped at byte 1445 on page
2257. Its descriptor grammar omitted doubles and double arrays. Both
readers now account for the two slots required by a scalar double and
the single slot for a reference. The tests also corrupt slot hints
and instructions to exercise the rejection path.

The [WAT renderer](evidence/wasm-25-before.log.gz) lacked real literals.
Its stack initializer also [lost the input expression](evidence/inv-machine.log.gz)
when forwarding to the shared renderer. With those paths restored, the
[binary reader](evidence/wasm-25.log.gz) stopped at byte 393 on page
2257. The dispatcher has to save one packed operand while converting
the other. A private signature tag now identifies real values. The
reader validates the scratch local and operand types before reconstructing
the expression. The [106 WebAssembly tests](evidence/wasm-packed-final.log.gz)
include previously untagged inputs.

Reuse the page list above. The candidate command assembles and executes
each module and checks both WAT and Wasm through JavaScript. To run a
second reader, set `WASM_RUST_TRANSLATOR` to an existing Rust executable.

```sh
node --max-old-space-size=192 experiments/issue-89/wasm-stack-candidates.mjs $pages
node --test --test-concurrency=1 js/tests/wasm-{signatures,binary}.test.js
node --max-old-space-size=256 --test --test-concurrency=1 \
  --test-name-pattern="binary64|unique|corrupted|jvm branches|cil branches|page ($(echo "$pages" | tr ' ' '|'))$" \
  js/tests/rosetta-{jvm,wasm,priority-inputs}.test.js
```

The [Wasm candidates](evidence/wasm-25-after.log.gz) and [JVM assembly](evidence/jvm-add.log.gz)
each covered all 25 pages. To populate only missing entries during
development, use `node experiments/issue-89/build-jvm-inputs.mjs --write --add`
and `node experiments/issue-89/build-wasm-inputs.mjs --add`. Full rebuilds
omit `--add`. All [57 focused tests](evidence/check-binary-25-final.log.gz)
passed. The [package check](evidence/fixture-six.log.gz) found all 537
statically referenced Cargo fixtures. The [inventory](evidence/inv-machine-after.log.gz)
still failed. Seven pages with contracts lack machine inputs and 281
lack SQL. The 25 additions overlap the SQL gaps.
