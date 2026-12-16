import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { add, multiply } from '../../js/src/index.js';
import { parseModule } from '../issue-32/source-obligations.mjs';
import { arithmeticParser } from './arithmetic.mjs';
import { emitRustTextArrayConstant } from '../../js/src/formal/emitter.js';

// Accept only the complete module profile emitted by the forward adapter.
// Re-emission checks the array length, escapes and lack of trailing items.
export function reverseStaticModule(source, translator) {
  const lines = source.split('\n');
  if (lines.pop() !== '') {
    return undefined;
  }
  const item = lines.pop();
  if (
    !lines.every(
      (line) =>
        line.startsWith('//!') &&
        !/[\r\u2028\u2029]/u.test(line) &&
        line.trimEnd() === line
    )
  ) {
    return undefined;
  }
  const match =
    /^pub\(crate\) const ([A-Z][A-Z_0-9]*): \[&str; [0-9]+\] = (\[.*\]);$/u.exec(
      item
    );
  if (!match) {
    return undefined;
  }
  const [, name, initializer] = match;
  let array;
  try {
    array = translator.toMeta(`let values = ${initializer};`, 'rust').main
      .statements[0]?.value;
  } catch {
    return undefined;
  }
  if (
    array?.kind !== 'ArrayLiteral' ||
    !array.elements.every(
      (element) => element.kind === 'Text' && element.value.isWellFormed()
    ) ||
    emitRustTextArrayConstant(name, array) !== item
  ) {
    return undefined;
  }
  const values = array.elements.map((element) => element.value);
  return [
    ...lines.map((line) => `//${line.slice(3)}`),
    `export const ${name} = Object.freeze(${JSON.stringify(values)});`,
    '',
  ].join('\n');
}

export const inputs = [
  [-7, 3],
  [0, 9],
  [12345, 6789],
];
export function* arithmeticExports(translator) {
  const source = readFileSync(
    new URL('../../js/src/index.js', import.meta.url),
    'utf8'
  );

  const grammar = arithmeticParser();
  const functions = { add, multiply };
  const checked = [];
  for (const item of parseModule(source, 'index.js').program.body) {
    const binding = item.declaration?.declarations?.[0];
    const name = binding?.id.name;
    if (!Object.hasOwn(functions, name)) {
      continue;
    }
    const { body, params } = binding.init;
    const normalized = source
      .slice(body.start, body.end)
      .replace(
        /[a-z]+/gu,
        (id) => ['x', 'y'][params.findIndex((param) => param.name === id)]
      )
      .replaceAll(' ', '');
    const tree = grammar.parse(normalized);
    const category =
      name === 'add' ? 'arithmetic.additive' : 'arithmetic.multiplicative';
    const operation = name === 'add' ? tree : tree.children[0];
    assert.equal(operation.children[1].kind, category);
    const fragment = source.slice(item.declaration.start, item.declaration.end);
    const rust = translator.translateFragment(fragment, 'javascript', 'rust');

    checked.push(name);
    yield { name, fragment, rust, original: functions[name] };
  }
  assert.deepEqual(checked.sort(), Object.keys(functions));
}
