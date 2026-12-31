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
- Use `{ syntax: 'ast' }` for a tree without layout. It works with either representation.

In Rust, `Translator::to_meta` keeps the CST on the result. Borrow it with `program.concrete()` and use `reconstruct_concrete` for the text. Call `node.layout()` for a node's child references. Use `to_sequence()`, `to_dictionary()` and `to_ast()` to select the representation. `Translator::from_meta` accepts either program view.

See the [runnable JavaScript example](../experiments/issue-81/layout.mjs) and the [Rust regression test](../rust/tests/source_layout.rs).

## Read the relative layout

The editor and `formatMeta(program, { layout: true })` show a sequence of
links. In Rust, call `format_form(&program.with_layout(), false)`. For a
Python program that imports math, declares a helper and prints its result,
the root layout might read as follows.

```text
  layout
    comment '# A sample'
    import 'import math'
    empty line
    function foo
    empty line
    function main
```

Look up each function under `functions`. Top-level statements form the
body of `function main`. If they surround a declaration, the layout names
the successive parts of main in source order. If the source also declares
a function called main, `entry true` identifies the script.

`style` summarizes the concrete language, line ending, final newline,
shortest nonempty indentation, opening brace placement and spacing around
recognized binary operators. The last two use the most frequent observed
choice. A function with comments, empty lines or unusual spacing can have
its own layout. For example, `whitespace '  ' (after a) (before +)` places
two spaces between those tokens in the preceding statement. An empty
quoted value means the tokens touch. Statement numbers start at one.
The specialized form keeps the reader's grammar items and refers to those
items by number.

The compact view is for inspection. For exact edits, token boundaries and
source reconstruction, keep the CST. The JavaScript option
`formatMeta(program, { layout: 'full' })` prints the complete record.

## Follow a program through the translator

In the example app, choose **Meta language** next to Output. The initial
**Generalized** view describes the shared operations. Choose **Specialized**
to inspect the reader's own concepts. **Source** and **Translation** select
which editor to read. Each side has its own concrete record. A recovered
fragment can be inspected even when it cannot run.

```js
const source = 'console.log(Math.abs(-7));\r\n';
const parsed = t.toMeta(source, 'javascript', { form: 'specialized' });
const shared = t.generalizeMeta(parsed);
const adapted = t.specializeMeta(shared, 'python', { from: 'javascript' });
const text = t.emitMeta(adapted, 'python', { from: 'javascript' });
console.log(text); // print(abs(-7))
console.log(reconstructConcrete(shared.layout.syntax) === source); // true
```

The first step produces a `SourceProgram`. Formal readers expose source
items, including the `console.log` and `Math.abs` calls. A reader that
already produces a semantic program, such as a machine instruction lifter,
keeps it in `program`. Edit these nodes before calling `generalizeMeta`.
The translator understands the edited tree without parsing the text again.
In JavaScript, a JSON round trip retains the concrete text and nested UTF-8
byte positions. For example, an edit to a numeric argument still points at
the span of its original literal.
The generalized program uses `print-line` and `absolute-value`. An ordinary
user call with the same name stays distinct through the `library` field.
A target can express the operation with its own constructs. The writer
performs the target support checks. To inspect the new concrete syntax,
read the emitted text with the target reader.

Use `toMeta(source, from, { form: 'generalized' })` to perform the first
two steps together. Explicit forms include serializable layout by default.
`fromMeta` accepts a generalized program and combines adaptation with writing.
Rust exposes the same stages as `parse_meta`, `generalize_meta`,
`specialize_meta` and `write_from`. Use `with_layout()` on a Rust tree for
display or serialization. Keep the original tree for semantic work.

Both command lines accept one form switch on the `meta` command. Each form
shows the relative layout in Links Notation. Add `--json` for complete
token and trivia data. Omit the form switch to keep the existing nested
text analysis.

```sh
echo 'console.log(Math.abs(-7));' | universal-translator meta javascript - --specialized
echo 'console.log(Math.abs(-7));' | universal-translator meta javascript - --generalized --json
```

## Choose an output style

Set `functionNaming` for declared functions and `variableNaming` for
parameters and local variables. References follow their declarations.
Omit either option to keep that role's target convention. For example,
the words in `item count` have five spellings.

| Option            | Result       |
| ----------------- | ------------ |
| `camel`           | `itemCount`  |
| `pascal`          | `ItemCount`  |
| `snake`           | `item_count` |
| `ada`             | `Item_Count` |
| `screaming-snake` | `ITEM_COUNT` |

```js
const code = 'function addOne(inputValue) { return inputValue + 1; }';
const options = {
  functionNaming: 'pascal',
  variableNaming: 'snake',
  indent: 2,
};
console.log(t.translate(code, 'javascript', 'python', options));
// def AddOne(input_value):
//   return input_value + 1
```

Use the same options with `translatePartial`, `fromMeta` or the live
translation API. For separate stages, pass naming to `specializeMeta`
and layout to `emitMeta`. Both CLIs accept `--function-naming` and
`--variable-naming`. Rust uses `Options::function_naming` and
`Options::variable_naming` with `formal::languages::Convention`.

An explicit `indent` (1 to 16 spaces or `tab`) or `braces` (`same-line`
or `next-line`) reformats the target. Go requires same-line braces.
Target restrictions still apply. For example, Ruby prefixes uppercase
local names with an underscore, and names that would collide can receive
distinct encoded spellings. SQL keeps the canonical internal names of
generated state columns. Naming options leave external library names,
string literals and comments alone.
