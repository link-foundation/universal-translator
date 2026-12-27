# Typed JVM inputs

The reviewed machine recipes covered 377 priority pages as Jasmin source.
The typed Java set already included 51 javac class files, with 50 pages in
common. Reassembling the other 327 pages independently gives 378 distinct
priority pages with one of these binary inputs. This count measures one
input direction on these pages. It does not establish complete contracts.

## Reproduction

Use the repository common library, a JDK with single-file source launch
and jasmin-sable with CUP on the class path. The builder uses the Ubuntu
jar locations by default. Set `JASMIN_CLASSPATH` for another installation.

```sh
node experiments/issue-89/build-jvm-inputs.mjs
bun test js/tests/rosetta-jvm.test.js
cargo test --test jvm_private_calls
JVM_RUST_TRANSLATOR=target/debug/universal-translator bun test js/tests/rosetta-jvm.test.js
```

The builder compiles the two common library classes in a temporary directory
and checks all expected observations before comparing the manifest. Use
`--write` only to replace the manifest after a reviewed recipe change.
The native check always assembles fresh bytes. The translators receive
the checked-in binaries. Each entry binds the recipe, revision, Python
source digest, generated Jasmin and assembled class. The tests change
type hints, jumps, slot usage, stack limits, calls and allocator instructions.

## Why binary readback failed

The earlier class reader rejected the private array allocator on 145 pages.
It also lost information that survived in Jasmin comments. A 64-bit word
can represent an integer, a Boolean or a text handle. Each public method
now loads and discards a versioned list of result and local sorts. It
contains no source program, control-flow decisions or expected output.
The readers check the slots against descriptors, parameter order, maximum
locals and full-scope local variable tables. The private allocator must
have the checked operation sequence.

The first disassembly experiment translated 146 of 327. Three large
methods exceeded 4,096 instructions. The other 178 failures occurred
during structured control flow recovery. In particular, nested branches on
page 401 ended at adjacent labels. Assembling both labels at one byte
offset discarded the distinction between the exits. One JVM no-op between
adjacent labels keeps their offsets distinct. The decoder checks stack
effects and jump destinations before lifting the ordered branches through
the existing Jasmin reader. It accepts at most 16,384 instructions per
method, 256 methods, 256 locals and stack slots per method, and 4 MiB of
class data and reconstructed assembly. A Java 46.0 class file named
`Program` carrying the type marker uses this ABI. This is a bounded
instruction subset and does not cover arbitrary Java libraries.

The local Java run matched all 508 observations, including files and
streams, with a 128 MiB heap cap. The initial 80 MiB cap failed to allocate
the sieve on page 11037. The JavaScript reader passed strict translation,
meaning comparison and execution for all 327 binaries. Rust verification
runs separately in the hosted job.
