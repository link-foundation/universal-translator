`renderTreeSitterNative` emits empty and singleton precedence declarations
which `parseGrammarLinks` rejects. A precedence order with fewer than two
entries imposes no ordering constraint, and can be omitted from executable
Links while preserving the original generator JSON separately.

Reproduced at `a79782093cae3b33606483ac9f3e1d05faf36de0`; the same unfiltered
render loop is present in `9d6f3bbfc4f967508350acb79cbac5e4b260bfbf`.

```js
import {
  importTreeSitterNative,
  renderTreeSitterNative,
} from './js/src/grammar-importers/tree-sitter-native.js';
import { parseGrammarLinks } from './js/src/grammar-links.js';

const native = importTreeSitterNative({
  name: 'singleton',
  precedences: [[{ type: 'STRING', value: 'only' }]],
  rules: { start: { type: 'STRING', value: 'x' } },
});
console.log(native.report); // { approximations: [], unsupported: [] }
parseGrammarLinks(renderTreeSitterNative(native));
```

Actual: `meta-language import parse error: links: precedences orders at least
two entries`. An empty order fails the same way. This also prevents converting
the pinned Nim grammar at `alaviss/tree-sitter-nim` commit
`ac72ba30d16edf0be021588a9301ede4accd6cf4`, before its reported scanner gaps
can be reviewed.

Suggested fix / consumer workaround: filter the rendering loop to orders with
`order.length > 1`. Retain orders with two or more entries and their relative
order. Add regression cases for empty, singleton, and multiple-entry orders,
and verify the rendered grammar can still parse accepted input and reject
other input. Our consumer uses a digest-checked dependency patch and archives
the full original `precedences` data in its lossless generator-data adapter.

Found during bulk conversion for
https://github.com/link-foundation/universal-translator/pull/58.
