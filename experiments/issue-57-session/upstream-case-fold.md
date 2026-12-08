`importTreeSitterNative` can emit invalid Links Notation while reporting no
unsupported constructs when a case-insensitive pattern contains a Unicode
character whose JavaScript case mapping has multiple code points.

Reproduced at `a79782093cae3b33606483ac9f3e1d05faf36de0`. The same case-folding
branches are present in `9d6f3bbfc4f967508350acb79cbac5e4b260bfbf`.

```js
import {
  importTreeSitterNative,
  renderTreeSitterNative,
} from './js/src/grammar-importers/tree-sitter-native.js';
import { parseGrammarLinks } from './js/src/grammar-links.js';

const native = importTreeSitterNative({
  name: 'case_fold',
  rules: { start: { type: 'PATTERN', value: 'ß', flags: 'i' } },
});
console.log(native.report); // { approximations: [], unsupported: [] }
parseGrammarLinks(renderTreeSitterNative(native));
```

The generated class contains `(char SS)`, since `'ß'.toUpperCase()` is `'SS'`.
Reading it throws `meta-language import parse error: links: a class character
must be one code point`. The class form `[ß]` has the same problem in the
other branch of `caseFold`.

Expected: either lower Unicode simple case folding faithfully, or list the
unsupported mapping in `report.unsupported` and emit a valid failing draft
production, consistent with the converter's other unsupported patterns.
Never report successful conversion with an unreadable grammar. A full fix
should also verify the accepted language against Tree-sitter's regex behavior;
expanding `SS` into a sequence would change that language.

Consumer workaround: guard multi-code-point mappings in both `char` branches
and throw `UnsupportedTreeSitterPattern`, so the existing per-production error
handling records the unsupported feature. This keeps the original generator
JSON and marks the result incomplete; it does not pretend to implement that
case folding. A finite input using explicit single-code-point character
alternatives can also avoid the failing conversion path.

Found while bulk converting external grammars for
https://github.com/link-foundation/universal-translator/pull/58. That consumer
adds a guarded dependency patch and regression cases for both pattern forms.
