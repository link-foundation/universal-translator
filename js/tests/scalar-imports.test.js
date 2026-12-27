import assert from 'node:assert/strict';
import { it } from 'test-anywhere';
import { createTranslator } from '../src/index.js';
import { lowerScalarImports } from '../src/meta/scalar-imports.js';
import { sameMeaning } from '../src/meta/tree.js';

const translator = createTranslator();
const source =
  '#include <stdio.h>\nint main(void) { int base = 7; printf("%d\\n", base + 2); }';

it('translates source runtime imports before planning SQL and Agda expressions', () => {
  const program = translator.toMeta(source, 'c');
  assert.deepEqual(program.imports, ['#include <stdio.h>']);
  for (const to of ['sql', 'agda']) {
    const result = translator.translate(source, 'c', to);
    assert.ok(sameMeaning(program, translator.toMeta(result, to)), result);
  }
});

it('retains unknown imports, source-specific imports and programs with calls', () => {
  const program = translator.toMeta(source, 'c');
  const options = { from: 'c', to: 'sql' };
  const mixed = {
    ...program,
    imports: [...program.imports, '#include <application.h>'],
  };
  const call = {
    ...program,
    main: { kind: 'Block', statements: [{ kind: 'Call', name: 'custom' }] },
  };
  for (const other of [mixed, call]) {
    assert.equal(lowerScalarImports(other, options), other);
  }
  for (const settings of [
    { ...options, from: 'swift' },
    { ...options, to: 'go' },
  ]) {
    assert.equal(lowerScalarImports(program, settings), program);
  }
});
