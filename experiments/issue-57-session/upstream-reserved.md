The native Tree-sitter importer ignores `grammar.reserved` and strips `RESERVED`
nodes without listing a lowering gap. This can change the accepted language
while reporting no unsupported constructs.

Reproduced at `a79782093cae3b33606483ac9f3e1d05faf36de0`. The same branches are
present in `9d6f3bbfc4f967508350acb79cbac5e4b260bfbf`.

```js
import {
  importTreeSitterNative,
  renderTreeSitterNative,
} from './js/src/grammar-importers/tree-sitter-native.js';
import { parseGrammarLinks } from './js/src/grammar-links.js';
import { compileGrammar } from './js/src/grammar-runtime.js';

const native = importTreeSitterNative({
  name: 'reserved',
  word: 'identifier',
  reserved: { global: [{ type: 'STRING', value: 'if' }] },
  rules: {
    start: {
      type: 'SEQ',
      members: [
        { type: 'STRING', value: 'if' },
        { type: 'STRING', value: ' ' },
        { type: 'SYMBOL', name: 'identifier' },
      ],
    },
    identifier: { type: 'PATTERN', value: '[a-z]+' },
  },
});
console.log(native.report); // { approximations: [], unsupported: [] }
compileGrammar(parseGrammarLinks(renderTreeSitterNative(native))).parse(
  'if if'
);
// Succeeds, although `if` is in the global reserved set.
```

The [Tree-sitter grammar DSL documentation](https://tree-sitter.github.io/tree-sitter/creating-parsers/2-the-grammar-dsl.html)
specifies that the first reserved set applies globally, and `reserved(wordset,
rule)` overrides it for contextual keywords. The literal token above is used
in the grammar, as required by that documentation. `if name` should parse;
`if if` should fail in the global context. Wrapping the final symbol in
`{ type: 'RESERVED', context_name: 'property', content: ... }` with `property: []`
should allow `if if` there. The importer currently treats the two contexts the
same.

Suggested implementation: include the active reserved set in keyword/token
lowering and honor the `RESERVED` override within the wrapped production,
without leaking it to adjacent or nested contexts. Add native differential
cases for the global set, an empty override, a nonempty override, and a return
to the global context.

Consumer workaround: preserve the entire generator JSON and mark nonempty
reserved-set declarations and `RESERVED` expressions unsupported until their
native lowering is implemented. Use an explicit failing draft rule for an
unsupported context, consistent with existing unsupported constructs. Do not
count these drafts as full grammar or semantic support.

Found while reviewing bulk grammar imports for
https://github.com/link-foundation/universal-translator/pull/58. The consumer
adds a digest-checked reporting guard and regression tests.
