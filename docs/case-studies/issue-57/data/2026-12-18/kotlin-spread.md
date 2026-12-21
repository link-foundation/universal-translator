While comparing Kotlin parsers for link-foundation/universal-translator#57 I found a case where a spread expression is accepted as a standalone statement.

## Reproduction

Parse each snippet separately with the Kotlin grammar. I used the 0.3.8 release WebAssembly parser and web-tree-sitter, then checked the productions in the [current grammar](https://github.com/fwcd/tree-sitter-kotlin/blob/d6af96d2e23ef0a8ff5ab512864378cf08fba311/src/grammar.json).

```kt
fun f() { *items }
```

The parser reports no syntax error and builds `(statements (spread_expression (simple_identifier)))`. Kotlin 2.5.0 KtPsiFactory reports an error. As a positive control both accept this.

```kt
fun f() = listOf(*items)
```

Another example is the following function.

```kt
fun f() = 6
 * 7
```

The released parser reads a multiplicative expression. Kotlin PSI rejects it. For a line break after the operator both accept the expression.

## Workaround and suggested change

For now check for a spread outside an argument list and reject it when inspecting the tree. Place arithmetic operators at the end of the preceding line.

Consider removing `spread_expression` from `_unary_expression` and `_expression_no_trailing_lambda`, retaining a spread production inside `value_argument` where the grammar already allows an optional asterisk. Check for a line break before the multiplicative operator independently, so the second example cannot be read as two statements either. Please add the standalone, argument and newline cases as parser corpus tests.
