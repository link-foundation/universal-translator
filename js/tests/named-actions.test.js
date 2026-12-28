import assert from 'node:assert/strict';
import { it } from 'test-anywhere';
import { createGrammarTranslator } from '../src/translator.js';
import { checkEquivalence } from '../src/translation/equivalence.js';
import { lowerNamedActions } from '../src/meta/named-actions.js';
import repeat from '../../examples/rosetta/10163.json' with { type: 'json' };

const translator = createGrammarTranslator();
const read = (source) => translator.toMeta(source, 'javascript');

it('reads back specialized calls and loops in every affected writer', () => {
  for (const to of [
    'bash',
    'gml',
    'agda',
    'blood',
    'crystal',
    'elixir',
    'kova',
    'rattle',
    'objc',
    'fortran',
    'nasm',
    'gas',
    'arm64',
    'cil',
    'jvm',
    'llvm',
    'wat',
  ]) {
    const result = checkEquivalence(translator, {
      source: repeat.source,
      from: 'javascript',
      to,
    });
    assert.deepEqual(result.differences, [], to);
  }
});

it('shares repeated action tuples and preserves dynamic argument evaluation', () => {
  const program = read(`function ping() { console.log(1); }
function pong() { console.log(2); }
function value() { console.log(3); return 42; }
function pair(a, n, b) { a(); console.log(n); b(); }
pair(ping, value(), pong);
pair(pong, 2, ping);
pair(ping, 1, pong);`);
  const lowered = lowerNamedActions(program, 'wat');
  const [first, second, third] = lowered.main.statements.map(
    (s) => s.expression
  );
  assert.equal(first.callee, third.callee);
  assert.notEqual(first.callee, second.callee);
  assert.equal(first.arguments.length, 1);
  assert.equal(first.arguments[0].callee, 'value');
  const body = lowered.functions.find((fn) => fn.name === first.callee).body;
  assert.equal(body.statements[0].expression.callee, 'ping');
  assert.equal(body.statements[2].expression.callee, 'pong');
  assert.equal(program.main.statements[0].expression.arguments.length, 3);
});

it('keeps native action arguments and refuses to strip escaping or shadowed names', () => {
  const program = read(repeat.source);
  assert.equal(lowerNamedActions(program, 'c'), program);
  for (const candidate of [
    repeat.source.replace('action();', 'const save = action; action();'),
    repeat.source.replace('action();', 'let ping = 0; action();'),
    repeat.source.replace('action();', 'let boundAction1 = 0; action();'),
    repeat.source.replace('action();', 'action(); repeatAction(ping, 0);'),
  ]) {
    const unsafe = read(candidate);
    assert.equal(lowerNamedActions(unsafe, 'wat'), unsafe);
  }
});
