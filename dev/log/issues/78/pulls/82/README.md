# Translating the recursive C key lookup

The [23 December report](issue-78.json) includes a complete function but relies on project-specific structure declarations, a byte alias, a parser callback and an invalid-condition sentinel. The [reply](issue-78-comments.json) acknowledged it. Reproduce from the checkout with node experiments/issue-81/reproduce.mjs. The original trace is [here](../../../81/pulls/82/before.txt.gz).

The scalar reader failed on C declarators, pointer traversal and callback calls. Returning the input unchanged would also miss C++ library declarations and namespace differences. The C-family path handles balanced groups, indexing, member access, type and indirection nodes, library operations, literals, comments and spacing. Both engines write the C++ equivalents from those nodes. The fallback runs only for appropriate syntax failures. Existing allocation and ownership errors remain errors. A change to the find-character operation in Meta changes the written call.

The [C++ strchr overload](https://en.cppreference.com/w/cpp/string/byte/strchr.html) keeps a mutable result for a mutable buffer. Include cstring and cstddef, qualify library operations and use a size cast for the pointer difference. Keep the project's record and callback names. A host must still supply their definitions. The fixture in experiments/issue-81/check.cpp supplies them independently.

See [verification](verification.txt.gz), js/tests/pointer-examples.test.js, rust/tests/pointer_examples.rs and [the harness commands](../../../81/pulls/82/compile.sh). The generated header compiled under C++17 with warnings as errors. Assertions cover static, recursive, callback and negative cases. Separate snippets exercise declarations, loop parts, predicates, literals, casts, writes and calls.
