import { readModules } from '../../experiments/issue-57-session/module-links.mjs';
import assert from 'node:assert/strict';
import { describe, it } from 'test-anywhere';
import { readSource } from '../../experiments/issue-57-session/module-bindings.mjs';
import { translateTextModule } from '../../experiments/issue-57-session/text-functions.mjs';

const path = 'js/src/natural/sources.js';
const forward = (source, files) =>
  translateTextModule(source, 'javascript', path, (name) => files.get(name));
const reverse = (source, files) =>
  translateTextModule(source, 'rust', `${path}.rs`, (name) => files.get(name));
const simple = `import shortText from './short-text.js';
import word from './v.js';
export const labels = {
  "alpha": shortText,
  "beta": "TEXT",
  "gamma": word,
  "omega": shortText,
};
`;
const dependencies = new Map([
  ['js/src/natural/short-text.js', 'export default "TEXT";\n'],
  ['js/src/natural/v.js', 'export default "💡";\n'],
]);

describe('tables using static text from sibling modules', () => {
  it('reconstructs the natural language catalogue and its vocabulary from both directions', () => {
    const js = readSource(path);
    const result = translateTextModule(js, 'javascript', path);
    assert.ok(result);
    const [module] = readModules(result.meta);
    const table = module.values.at(-1);
    const imported = module.values.find(({ id }) => id === 'module-import');
    assert.equal(imported.values[0].id, 'sources-vocabulary.js');
    assert.equal(table.id, 'text-table-export');
    assert.equal(table.values.at(-1).values[1].id, 'module-import');
    const recovered = reverse(result.output, result.dependencies);
    assert.equal(recovered.meta, result.meta);
    assert.equal(recovered.output, js);
    const dependency = 'js/src/natural/sources-vocabulary.js';
    assert.equal(
      recovered.dependencies.get(dependency),
      readSource(dependency)
    );
  });

  it('retains the identity of repeated references even when a literal has the same value', () => {
    const result = forward(simple, dependencies);
    assert.ok(result);
    const recovered = reverse(result.output, result.dependencies);
    assert.equal(recovered.output, simple);
    assert.deepEqual(recovered.dependencies, dependencies);
    assert.equal(recovered.meta, result.meta);
    assert.equal(reverse(result.output, new Map()), undefined);
    const missing = () => {
      throw Object.assign(new Error('missing'), { code: 'ENOENT' });
    };
    assert.equal(
      translateTextModule(simple, 'javascript', path, missing),
      undefined
    );
    assert.throws(
      () =>
        translateTextModule(simple, 'javascript', path, () => {
          throw new Error('read failure');
        }),
      /read failure/u
    );

    const unbound = result.output.replace(
      'ut_short_text::DEFAULT',
      'ut_missing::DEFAULT'
    );
    assert.equal(reverse(unbound, result.dependencies), undefined);
  });

  it('requires local default exports with no evaluation effects or extra bindings', () => {
    for (const value of [
      undefined,
      'export const WORD = "w";\n',
      'export default "text";\nexport const WORD = "w";\n',
      'export default expression();\n',
      'export default "text";\nsideEffect();\n',
      simple,
    ]) {
      const files = new Map(dependencies);
      files.set('js/src/natural/v.js', value);
      assert.equal(forward(simple, files), undefined);
    }
    const other = new Map(dependencies);
    other.set('js/src/v.js', 'export default "x";\n');
    for (const source of [
      simple.replace('./v.js', '../v.js'),
      simple.replace('word,', 'word(),'),
      simple.replace('word,', 'other,'),
      simple.replace('import word', 'import { word }'),
      simple.replace('import word', 'import shortText'),
      simple.replace('"alpha"', '["alpha"]'),
      simple.replace('word,', '"unused",'),
      simple.replace('labels', 'word'),
      simple.replace('const labels', 'let labels'),
    ]) {
      assert.equal(forward(source, other), undefined);
    }
  });
});
