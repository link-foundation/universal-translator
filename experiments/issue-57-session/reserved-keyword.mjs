import { createGrammarWorkspace } from '../../js/src/index.js';
import {
  importTreeSitterNative,
  renderTreeSitterNative,
} from '../../vendor/meta-language-grammar/src/grammar-importers/tree-sitter-native.js';
const grammar = {
  name: 'reserved',
  word: 'identifier',
  reserved: { global: [{ type: 'STRING', value: 'if' }], property: [] },
  rules: {
    start: {
      type: 'SEQ',
      members: [
        { type: 'STRING', value: 'if' },
        { type: 'STRING', value: ' ' },
        {
          type: 'RESERVED',
          context_name: 'property',
          content: { type: 'SYMBOL', name: 'identifier' },
        },
      ],
    },
    identifier: { type: 'PATTERN', value: '[a-z]+' },
  },
};
const imported = importTreeSitterNative(grammar);
const source = renderTreeSitterNative(imported);
const workspace = createGrammarWorkspace();
workspace.import({ id: 'reserved', language: 'toy', format: 'links', source });
console.log(
  JSON.stringify(
    {
      grammar,
      report: imported.report,
      acceptsIdentifier: workspace.parse('if name', { sourceId: 'reserved' })
        .ok,
      acceptsReserved: workspace.parse('if if', { sourceId: 'reserved' }).ok,
    },
    null,
    2
  )
);

const globalGrammar = globalThis.structuredClone(grammar);
globalGrammar.rules.start.members[2] = { type: 'SYMBOL', name: 'identifier' };
const globalNative = importTreeSitterNative(globalGrammar);
const globalWorkspace = createGrammarWorkspace();
globalWorkspace.import({
  id: 'global',
  language: 'toy',
  format: 'links',
  source: renderTreeSitterNative(globalNative),
});
console.log(
  JSON.stringify(
    {
      globalReport: globalNative.report,
      globalAcceptsReserved: globalWorkspace.parse('if if', {
        sourceId: 'global',
      }).ok,
    },
    null,
    2
  )
);
