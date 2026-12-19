import { Parser, Language } from 'web-tree-sitter';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import samples from '../../data/grammars/bash/scanner-samples.json' with { type: 'json' };

const bytes = readFileSync(process.argv[2]);
console.log(createHash('sha256').update(bytes).digest('hex'));
await Parser.init();
const parser = new Parser();
parser.setLanguage(await Language.load(bytes));
try {
  for (const { feature, source } of samples) {
    if (
      feature.includes('radix') ||
      feature.includes('arithmetic substitution') ||
      feature.includes('descriptor redirect')
    ) {
      const tree = parser.parse(source);
      console.log(feature, tree.rootNode.hasError, tree.rootNode.toString());
      tree.delete();
    }
  }
} finally {
  parser.delete();
}
