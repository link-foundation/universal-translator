import { expect, it } from 'test-anywhere';
import { readFileSync } from 'node:fs';
import { createGrammarWorkspace, reconstructConcrete } from '../src/index.js';
import {
  importTreeSitterNative,
  renderTreeSitterNative,
} from '../../vendor/meta-language-grammar/src/grammar-importers/tree-sitter-native.js';

const cases = JSON.parse(
  readFileSync(new URL('../../data/grammar-case-folding.json', import.meta.url))
);
for (const fixture of cases) {
  it(`preserves Unicode simple folding: ${fixture.name}`, () => {
    const native = importTreeSitterNative({
      name: 'unicode',
      rules: { start: { type: 'PATTERN', value: fixture.pattern, flags: 'i' } },
    });
    expect(native.report.unsupported).toEqual([]);
    const source = renderTreeSitterNative(native);
    expect(source).toBe(fixture.grammar);
    const workspace = createGrammarWorkspace();
    workspace.import({
      id: 'unicode',
      language: 'toy',
      format: 'links',
      source,
    });
    for (const [samples, ok] of [
      [fixture.accept, true],
      [fixture.reject, false],
    ]) {
      for (const text of samples) {
        const result = workspace.parse(text, {
          sourceId: 'unicode',
          limits: { stepLimit: 10_000, maxDepth: 32 },
        });
        expect(result.ok, `${fixture.name}: ${text}`).toBe(ok);
        expect(reconstructConcrete(result.syntax)).toBe(text);
      }
    }
  });
}
