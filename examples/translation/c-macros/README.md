# C definitions in C++17

Try the three-row [conditions table](conditions.h) from [issue 98](https://github.com/link-foundation/universal-translator/issues/98) from the repository root.

```sh
node bin/universal-translator.js translate c cpp examples/translation/c-macros/conditions.h --all-or-nothing --cpp-macros constexpr
```

Use `cppMacros` in JavaScript or HTTP requests, or `Options.cpp_macros` with the
corresponding `CppMacros` variant in Rust. The example app offers the same choices
for C to C++. Use a list of definitions or a header with one outer
`#ifndef NAME` / `#define NAME` / `#endif` guard. Line continuations are joined
before interpretation. Both readers preserve the guard, `#pragma once`,
literal includes and standalone comments in order. A block comment can
span multiple lines. When a replacement becomes a C++ declaration, its
comments appear in order immediately above the declaration. Only the macro
definitions inside the guard are candidates for conversion. Both readers
retain nested `#if`, `#ifdef`, `#ifndef`, `#elif` and `#else` branches. The
target preprocessor selects the active definitions. Any C++ support headers
appear before the first conditional group so every branch can use them.
Mixed declarations still require a full preprocessing context.

| Setting              | Output and assumptions                                                                                                                                                |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `preserve` (default) | Keep the preprocessor interface, including stringification and token pasting.                                                                                         |
| `auto`               | Convert rectangular callback tables to token arrays and keep other definitions.                                                                                       |
| `constexpr`          | An array of rows of string views. Each cell records source tokens, so unresolved identifiers such as `PROT_READ` need no declarations.                                |
| `values`             | An array of tuples. Each row must have the same tuple type and every field must be a valid constant expression in scope.                                              |
| `visitor`            | A function template that calls a visitor once per row in order. Supply declarations for the field expressions before the generated code.                              |
| `inline`             | Variables for constants and generic lambdas for simple expression macros. Only use for pure expressions where argument copying and single evaluation are appropriate. |

For table conversion the sole parameter must be called repeatedly with
nonempty fields of equal arity. Nested calls, quoted commas and comments
are handled. The converter does not expand other macros or rewrite call
sites. Choose `preserve` for callers that rely on textual substitution.
The static assertions in `js/tests/c-macros.test.js` illustrate how to use
each representation.
