import assert from 'node:assert/strict';
import { it } from 'test-anywhere';
import {
  createTranslator,
  generalize,
  reconstructConcrete,
  specialize,
} from '../src/index.js';
import { translatePair } from '../src/live/translate-pair.js';
import { collectionOperations } from '../src/meta/collections.js';
import { runtimeOperations } from '../src/meta/runtime-operations.js';

const t = createTranslator();
const source = '// π\r\nconsole.log(Math.abs(-7));\r\n';
const from = 'javascript';

it('keeps nested byte ranges when generalizing a saved concrete tree', () => {
  const parsed = t.toMeta(source, from, { form: 'specialized' });
  const saved = JSON.parse(JSON.stringify(parsed));
  const restored = t.generalizeMeta(saved);
  assert.deepEqual(restored, t.generalizeMeta(parsed));
  const call = restored.main.statements.at(-1).expression;
  assert.equal(call.layout.start, 7);
  const { start, end } = call.arguments[0].arguments[0].layout;
  assert.equal(Buffer.from(source).subarray(start, end).toString(), '-7');
  assert.deepEqual(saved, JSON.parse(JSON.stringify(parsed)));
});

it('includes the minus sign on saved exponents in left-associative grammars', () => {
  for (const [language, text] of [
    ['matlab', 'disp(2 ^ -3);'],
    [
      'vb',
      'Module Program\nSub Main()\nConsole.WriteLine(2 ^ -3)\nEnd Sub\nEnd Module\n',
    ],
  ]) {
    const parsed = t.toMeta(text, language, { form: 'specialized' });
    const restored = t.generalizeMeta(JSON.parse(JSON.stringify(parsed)));
    const call = restored.main.statements.at(-1).expression;
    const { start, end } = call.arguments[0].right.layout;
    assert.equal(
      Buffer.from(text).subarray(start, end).toString(),
      '-3',
      language
    );
  }
});

it('restores grouped comment ranges when generalizing a saved tree', () => {
  const input = `// π 😀

// π 😀
function plus(a) {
  return a + 5;
}
// π 😀
console.log(plus(2));`;
  for (const language of ['english', 'wat']) {
    const text = t
      .translate(input, from, language)
      .replaceAll(/\r?\n/gu, '\r\n');
    const parsed = t.toMeta(text, language, { form: 'specialized' });
    const saved = JSON.parse(JSON.stringify(parsed));
    for (const representation of ['dictionary', 'sequence']) {
      const options = { representation };
      assert.deepEqual(
        t.generalizeMeta(saved, options),
        t.generalizeMeta(parsed, options),
        language
      );
    }
  }
});

it('can edit a specialized tree and generalize it without parsing its source again', () => {
  const parsed = t.toMeta(source, from, { form: 'specialized' });
  assert.equal(parsed.kind, 'SourceProgram');
  assert.equal(parsed.language, from);
  assert.equal(reconstructConcrete(parsed.layout.syntax), source);
  const call = parsed.items.at(-1).expression;
  assert.equal(call.callee, 'console.log');
  call.arguments[0].arguments[0].value = -11;
  const general = t.generalizeMeta(parsed);
  assert.equal(reconstructConcrete(general.layout.syntax), source);
  const print = general.main.statements.at(-1).expression;
  assert.equal(print.callee, 'print-line');
  assert.equal(print.arguments[0].callee, 'absolute-value');
  assert.equal(print.arguments[0].arguments[0].value, -11);
  assert.match(t.fromMeta(general, 'python', { from }), /print\(abs\(-11\)\)/u);
  assert.equal(call.callee, 'console.log');
});

it('keeps concrete syntax through generalized and specialized readings across reader families', () => {
  for (const language of ['javascript', 'python@3', 'english', 'wat']) {
    const text = t.translate('console.log(7);', from, language);
    const parsed = t.toMeta(text, language, { form: 'specialized' });
    const general = t.toMeta(text, language, { form: 'generalized' });
    assert.equal(reconstructConcrete(parsed.layout.syntax), text);
    assert.equal(reconstructConcrete(general.layout.syntax), text);
    assert.equal(
      t.fromMeta(t.generalizeMeta(parsed), 'python', { from: language }),
      'print(7)\n'
    );
    assert.equal(
      t.fromMeta(general, 'python', { from: language }),
      'print(7)\n'
    );
    assert.equal(
      t.emitMeta(
        t.specializeMeta(general, 'python', { from: language }),
        'python',
        { from: language }
      ),
      'print(7)\n'
    );
  }
  assert.throws(() => t.toMeta(source, from, { form: 'typo' }), /form/u);
  assert.deepEqual(
    specialize(t.toMeta(source, from, { form: 'generalized', syntax: 'ast' })),
    t.toMeta(source, from)
  );
});

it('offers generalized and source-specific concrete views in either edit direction', () => {
  for (const reverse of [false, true]) {
    const result = translatePair({
      input: source,
      from,
      to: 'python',
      reverse,
    });
    const view = result.views[Number(reverse)];
    assert.match(view.meta, /call print-line/u);
    assert.match(view.specializedMeta, /call console.log/u);
    assert.match(
      result.views[Number(!reverse)].specializedMeta,
      /call print\n/u
    );
    for (const side of result.views) {
      assert.match(side.meta, /concrete-syntax/u);
      assert.match(side.specializedMeta, /concrete-syntax/u);
    }
  }
});

it('retains the incomplete input in both views without inventing an executable program', () => {
  const { views } = translatePair({
    input: 'console.log(1 + );',
    from,
    to: 'python',
    fragment: true,
  });
  assert.equal(views[0].program, undefined);
  for (const field of ['meta', 'specializedMeta']) {
    assert.match(views[0][field], /missing/u);
    assert.match(views[0][field], /concrete-syntax/u);
  }
});

it('specializes only explicit library calls with an exact positional signature', () => {
  const user = {
    kind: 'Call',
    callee: 'absolute-value',
    arguments: [{ kind: 'Name', name: 'x' }],
  };
  for (const call of [
    user,
    { ...user, library: 'standard', arguments: [] },
    { ...user, library: 'standard', callee: 'constructor' },
  ]) {
    assert.deepEqual(specialize(call), call);
  }
  assert.equal(
    specialize({ ...user, library: 'standard' }).kind,
    'AbsoluteValue'
  );
});

it('uses registered signatures to distinguish shared operations at every depth', () => {
  for (const [operation, { arity }] of collectionOperations) {
    const value = {
      kind: 'CollectionCall',
      operation,
      arguments: Array.from({ length: arity }, (_, i) => ({
        kind: 'Name',
        name: `a${i}`,
      })),
    };
    const call = generalize(value);
    assert.equal(call.callee, operation);
    assert.equal(call.library, 'standard');
    assert.ok(!Object.hasOwn(call, 'operation'));
    assert.deepEqual(specialize(call), value);
    const invalid = {
      ...call,
      arguments: [
        ...call.arguments,
        value.arguments[0] ?? { kind: 'Number', value: 0 },
      ],
    };
    assert.deepEqual(specialize(invalid), invalid);
  }
  for (const [kind, { arity }] of Object.entries(runtimeOperations)) {
    const node = {
      kind,
      arguments: Array.from({ length: arity }, (_, value) => ({
        kind: 'Number',
        value,
      })),
    };
    const tree = { kind: 'PrintError', value: node, newline: true };
    const result = generalize(tree);
    assert.equal(result.expression.callee, 'print-error-line');
    assert.equal(result.expression.arguments[0].kind, 'Call', kind);
    assert.deepEqual(specialize(result), tree);
  }
});
