# Collections and records in whole programs

| Example                          | Native verification                                                                     |
| -------------------------------- | --------------------------------------------------------------------------------------- |
| `associative-array-creation.js`  | Updating an existing key keeps the map at two entries and stores the replacement value. |
| `associative-array-iteration.js` | Keys print as amber, blue and red after insertion in a different order.                 |
| `stack.js`                       | Peek and pop return the newest entry, followed by the oldest entry.                     |
| `queue-definition.js`            | Peek and dequeue return the oldest entry, followed by the newest entry.                 |
| `empty-collections.js`           | All three empty collections report size zero.                                           |
| `array-growth.js`                | Appending updates the length and exposes the new element by index.                      |
| `record-write.js`                | An integer field is read and updated while the second field retains its value.          |

Run the examples with the JavaScript engine, then add the Rust binary as an
argument to check both engines. Node.js 24, Python 3, Ruby and `rustc` run
the emitted programs. Each translation is also translated back to
JavaScript and run against the same expected output.

```sh
node examples/programs/collections/verify-native.mjs
cargo build --locked --bin universal-translator
node examples/programs/collections/verify-native.mjs target/debug/universal-translator
```

Both engines represent an array append as `ArrayAppend`, with native
spellings for JavaScript, TypeScript, Python, Ruby, Rust, C++, Swift and
Nim. The ontology reports the `array-growth` capability for other targets.

JavaScript and Rust record writers support scalar fields. Records with a
uniform, observed field sort carry that sort in the shared representation.
Open or heterogeneous constructors can retain generic fields. Other
writers report their limitation through the `record` capability.
