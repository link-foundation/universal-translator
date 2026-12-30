# Collections and records in whole programs

| Example                                                               | Native verification                                                                                                                 |
| --------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| [`associative-array-creation.js`](../associative-array-creation.js)   | Updating an existing key keeps the map at two entries and stores the replacement value.                                             |
| [`associative-array-iteration.js`](../associative-array-iteration.js) | Keys print as amber, blue and red after insertion in a different order.                                                             |
| [`stack.js`](../stack.js)                                             | Peek and pop return the newest entry, followed by the oldest entry.                                                                 |
| `stack-in-branch.js`                                                  | A stack pushed inside a branch can be read as text outside that branch.                                                             |
| [`queue-definition.js`](../queue-definition.js)                       | Peek and dequeue return the oldest entry, followed by the newest entry.                                                             |
| `empty-collections.js`                                                | All three empty collections report size zero.                                                                                       |
| `array-growth.js`                                                     | Appending updates the length and exposes the new element by index.                                                                  |
| `empty-array-growth.rs`                                               | A vector created with `Vec::new()` grows from zero to one element.                                                                  |
| [`numeric-array-arguments.js`](numeric-array-arguments.js)            | Ada, AArch64, GNU x86-64, NASM, CIL, Jasmin, LLVM and WebAssembly pass real and integer array literals, including an empty literal. |
| [`numeric-array-assumed-shape.js`](numeric-array-assumed-shape.js)    | GNU Fortran runs real and integer array calls, including a named empty vector.                                                      |
| [`numeric-array-lengths.js`](numeric-array-lengths.js)                | C, Objective-C and Pascal preserve array lengths through calls, including empty arrays.                                             |
| `record-write.js`                                                     | An integer field is read and updated while the second field retains its value.                                                      |
| `record-sorts.rs`                                                     | A concrete Rust record stores and updates text, boolean and real fields.                                                            |

Run the examples with the JavaScript engine, then add the Rust binary as an
argument to check both engines. Node.js 24, Python 3, Ruby, `rustc` and `g++`
run the emitted programs. Bash, Swift, Nim, GNU Fortran, ILAsm, Jasmin and LLVM are
checked when installed. Each translation is also translated back to JavaScript and run
against the same expected output. Add `--all-collections` to include each
collection target with an available toolchain.

```sh
node examples/programs/collections/verify-native.mjs
cargo build --locked --bin universal-translator
node examples/programs/collections/verify-native.mjs target/debug/universal-translator
```

Both engines represent an array append as `ArrayAppend`, with native
spellings for JavaScript, TypeScript, Python, Ruby, Rust, Go, C++, Swift,
Nim and Bash. Bash accepts one word in `items+=(word)` after an array
initializer. Quote variable expansions to preserve spaces. In Go,
`items = append(items, value)` updates the slice header.
A different destination or multiple appended values do not match this
one-element operation. The ontology reports the `array-growth` capability
for other targets.

Objective-C, Fortran, MATLAB and GML preallocate an integer array when
consecutive appends or a fixed counting loop determine its final length.
The reader checks the initialization, cursor updates and capacity before
recovering appends. Reading the length between two appends prevents this
lowering because it would expose the unused tail.

JavaScript, TypeScript and Rust record writers support scalar fields.
TypeScript uses `declare` fields and explicit constructor parameter types.
Integer and real fields both use `number`, with literal constructor arguments
distinguishing their sorts on read-back. Unresolved fields use `unknown`. A record program
can construct instances, read their fields and assign values with the same
field sort in the main program scope. Records with a uniform, observed
field sort carry that sort in the shared representation. Open or
heterogeneous constructors can retain generic fields. Other writers report
their limitation through the `record` capability.
