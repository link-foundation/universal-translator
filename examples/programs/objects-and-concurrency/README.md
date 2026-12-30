# Classes, threads, and sockets

| Rosetta task         | Source                            | Behavior verified                                                                            |
| -------------------- | --------------------------------- | -------------------------------------------------------------------------------------------- |
| Classes              | [JavaScript](classes.js)          | Mutating two instances keeps their fields independent.                                       |
| Polymorphism         | [JavaScript](polymorphism.js)     | One call site dispatches to each object's own method.                                        |
| Concurrent computing | [Python](concurrent-computing.py) | Two workers start before either join, and each join returns its worker's result.             |
| Sockets              | [Python](sockets.py)              | A client and server exchange UTF-8 data over a TCP connection on an ephemeral loopback port. |

The class fixtures use instance methods and constructor assignments that
copy parameters into fields. JavaScript ES6 and later, Python 2 and 3, TypeScript, PHP, C#, Dart and Groovy preserve that object
model, including method calls through a function parameter.

The machine targets and the [targets with a handle type](../../../data/object-targets.json)
represent integer fields and a class tag in a shared map per instance.
A generated dispatcher checks the tag before calling a method. Blood, Crystal,
Elixir, Kova and Rattle embed their collection adapters in the emitted file.
For profiles with an external [map library](../../../common-library/), including JavaScript ES5,
the native verifier copies the library next to the translated file.

The sockets and
thread fixtures use the [common library](../../../common-library/README.md)
in Python 3 and Rust.

Run the examples with native JavaScript, Python, and Rust runtimes. The
verifier runs the source and each supported translation and compares their
output.

```sh
node examples/programs/verify-native.mjs --jobs=1 --require-all --tasks=classes,polymorphism,concurrent-computing,sockets javascript python rust
```

Add `--translator=target/debug/universal-translator` to use the Rust
translator and `--common-library` to route ordinary printing through the
common library as well.
