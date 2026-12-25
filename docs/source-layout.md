# Source layout in Meta

A text reading has two parts. The typed nodes describe what the program does. The concrete syntax tree (CST) records the source, including comments, delimiters, indentation and line endings. Editing the typed tree changes what the writer emits. The retained CST still describes the original input.

## Read the source

```js
import {
  createTranslator,
  reconstructConcrete,
  materializeMeta,
} from '@link-foundation/universal-translator';

const t = createTranslator();
const source = '// π\r\nfunction plus(a) { return a + 1; }\r\n';
const program = t.toMeta(source, 'javascript');
console.log(reconstructConcrete(program.layout.syntax) === source); // true
console.log(program.functions[0].body.statements[0].value.layout);
const sequence = materializeMeta(program, { representation: 'sequence' });
console.log(t.fromMeta(sequence, 'python'));
```

By default the dictionary groups functions, imports, comments and top-level statements. Each node exposes a layout with child references. A reference identifies a field, a list index when applicable and the half-open UTF-8 byte range when a source position is available. The program uses `main.statements` to address individual top-level statements. The root owns the tokens and trivia once. A production can span many leaves. Generated nodes can have no unique source range. Line-based readers use lexical leaves and line ranges. A wrapped fragment retains only the original snippet.

## Choose a representation

- Use `toMeta(source, from, { representation: 'sequence' })` for a program with ordered `items`. Each item carries the original field and value. Positioned items follow source order. Unpositioned items follow them in field order. Both views work with `fromMeta`.
- Use `toMeta(source, from, { syntax: 'cst' })` or `materializeMeta(program)` for JSON that includes layout. In the default in-memory view the layout properties are non-enumerable so existing walkers and semantic comparisons continue to operate on meaning alone.
- Use `{ syntax: 'ast' }` for a tree without layout. It works with either representation. To inspect layout in Links Notation, use `formatMeta(program, { layout: true })`.

In Rust, `Translator::to_meta` keeps the CST on the result. Borrow it with `program.concrete()` and use `reconstruct_concrete` for the text. Call `node.layout()` for a node's child references. Use `to_sequence()`, `to_dictionary()` and `to_ast()` to select the representation. `Translator::from_meta` accepts either program view.

See the [runnable JavaScript example](../experiments/issue-81/layout.mjs) and the [Rust regression test](../rust/tests/source_layout.rs).
