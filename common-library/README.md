# Common library

The issue describes a "common library" route for translation. Each
language gets a small library with the same operations. A program is
translated to the meta language, its print statements are replaced by
calls to the library, and then translation into another language that has
the same library is nearly line for line.

The library smooths over standard-library differences. Every implementation
has these four output operations, with names spelled by each language's
convention.

| Operation               | Effect                       |
| ----------------------- | ---------------------------- |
| `printLine(text)`       | write the text and a newline |
| `writeText(text)`       | write the text               |
| `writeInteger(integer)` | write the integer in decimal |
| `endLine()`             | write a newline              |

Translate with the library like this:

```sh
node bin/universal-translator.js translate javascript python examples/programs/fizz-buzz.js --common-library
```

`examples/programs/verify-native.mjs --common-library` runs every
translation next to its language's library and compares the output with
the original. Reading calls to the output operations recovers plain print
statements.

## Maps, stacks, and queues

JavaScript, TypeScript, Python, Ruby and Rust implement the collection
operations. The following table uses the portable operation names stored
in `CollectionCall` nodes. Library functions use camel case in JavaScript
and TypeScript and snake case in Python, Ruby and Rust.

| Collection | Operations and arguments                                                                                               |
| ---------- | ---------------------------------------------------------------------------------------------------------------------- |
| Map        | `map-create()`, `map-set(map, key, value)`, `map-get(map, key)`, `map-has(map, key)`, `map-keys(map)`, `map-size(map)` |
| Stack      | `stack-create()`, `stack-push(stack, value)`, `stack-pop(stack)`, `stack-peek(stack)`, `stack-size(stack)`             |
| Queue      | `queue-create()`, `queue-enqueue(queue, value)`, `queue-dequeue(queue)`, `queue-peek(queue)`, `queue-size(queue)`      |

Map keys are text. Setting an existing key replaces its value. `map-keys`
returns a snapshot of the keys in ascending Unicode code point order.
Stacks remove the newest entry and queues remove the oldest entry.
Peeking leaves the entry in place. Looking up a missing key or reading an
empty stack or queue raises a native error. Use one portable scalar sort
per collection when translating to Rust.

Import the common library to identify calls when reading source. The
writer adds the destination library import for collection calls. The
`commonLibrary` option also routes output through the common library.
TypeScript uses `common-library.ts` and `common-library.mjs` with the
declarations in `common-library.d.mts`. TypeScript callers can supply an
element type when creating a collection, as in `mapCreate<number>()`.

See the [collection examples](../examples/programs/collections/README.md)
for executable translations and expected output.

## Rocq host I/O

Rocq programs with stdin, file, or command-line argument operations load
`common_library_io.v` after the action prelude. Actions sequence host calls
and stdout when the program is extracted to OCaml. Run these commands in the
directory containing the translation and both `common_library_io.v` and
`rocq_host_io.ml`. Copy `common_library.v` alongside them for translations
made with `--common-library`.

```sh
rocq compile program.v
printf 'let () = ignore (Extracted.main () "")\n' > run.ml
ocamlfind ocamlopt -thread -package rocq-runtime.kernel -linkpkg \
  rocq_host_io.ml extracted.mli extracted.ml run.ml -o program
./program 'first argument' 'second argument'
```
