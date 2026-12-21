# Unicode scalar text operations

The meta language treats text as a sequence of Unicode scalar values. For example, `a😀é` has four scalars. The emoji counts once, and the final accent counts separately from `e`.

| Meta node        | Capability                 | Controlled-language call         | Result                                                                                                                     |
| ---------------- | -------------------------- | -------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `TextLength`     | `text-length`              | `scalar-length(text)`            | Number of scalars                                                                                                          |
| `TextItem`       | `text-indexing`            | `scalar-at(text, position)`      | The scalar at a zero-based position as text, or empty text outside the range                                               |
| `TextSlice`      | `text-substring`           | `scalar-slice(text, start, end)` | The half-open range from `start` up to `end`, with both bounds clamped to the length and an empty result if `end <= start` |
| `TextCharacters` | `text-character-iteration` | `scalar-characters(text)`        | A sequence of one-scalar texts in order                                                                                    |
| `TextCompare`    | `text-comparison`          | `scalar-compare(left, right)`    | `-1`, `0` or `1` in lexicographic scalar order, without normalization or locale collation                                  |

Text inputs must contain valid Unicode scalar values. The support table records targets whose text representation cannot hold U+0000 literals. A portable program's capabilities can be inspected with `unsupportedConcepts` in JavaScript or `unsupported_concepts` in Rust. C and Objective-C find scalar boundaries in UTF-8 for length, indexing, and slicing. Indexing and slicing keep their results in runtime-owned text storage. Comparison uses UTF-8 byte order, which preserves scalar order for valid input. For iteration, C stores the scalar strings in one allocation with their pointer table. Compile with [common_library.h](../common-library/common_library.h) on the include path. The reader checks the length passed with a managed array to each function. Objective-C still lacks this sequence representation. Ada decodes UTF-8 once and returns a zero-based array of unbounded strings. A space before the input protects a leading byte order mark, and the loop skips that space. Pascal counts the leading bytes in valid UTF-8, allocates a dynamic array once and copies each scalar, including embedded NULs, into its own UTF8String. Perl splits decoded text into characters. JavaScript ES5 matches a surrogate pair before considering a single code unit. The machine writers can print immediate text literals, and decline all five operations because their runtime values cannot hold text.

Native writers emit the helpers a program uses. Both readers recognize these helpers by their definitions. Built-in operations on C and C++ byte strings retain their native meaning. The examples below exercise the scalar operations through both translation engines and use the repository's native verification runner.

The shared ontology distinguishes source library bindings by their meaning. For example, Python `len(text)` counts Unicode scalars, and JavaScript `text.length` counts UTF-16 code units. The latter uses `TextUtf16Length` in the meta language and `utf16-length(text)` in controlled language. An unsupported translation names the source member in its diagnostic. Extend the bindings in `data/ontology/concepts.lino` and add a task that exercises the new meaning when introducing another member.

- [Reverse a string](../examples/programs/reverse-a-string.js)
- [String length](../examples/programs/string-length.js)
- [Substring](../examples/programs/substring.js)
- [String comparison](../examples/programs/string-comparison.js)
- [Palindrome detection](../examples/programs/palindrome-detection.js)
- [Count occurrences of a substring](../examples/programs/count-occurrences-of-a-substring.js)
- [Library member resolution](../examples/programs/library-member-resolution.js)
