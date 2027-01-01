import assert from 'node:assert/strict';
import { it } from 'test-anywhere';
import { createGrammarTranslator } from '../src/translator.js';
import { checkEquivalence } from '../src/translation/equivalence.js';
import { lowerNamedActions } from '../src/meta/named-actions.js';
import twice from '../../examples/rosetta/245.json' with { type: 'json' };
import calls from '../../examples/rosetta/7434.json' with { type: 'json' };
import integration from '../../examples/rosetta/796.json' with { type: 'json' };
import pairs from '../../examples/rosetta/22236.json' with { type: 'json' };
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
    const examples = [repeat, pairs, twice, calls];
    // Shell arithmetic cannot represent the real-valued integration inputs.
    if (to !== 'bash') {
      examples.push(integration);
    }
    for (const { source } of examples) {
      const result = checkEquivalence(translator, {
        source,
        from: 'javascript',
        to,
      });
      assert.deepEqual(result.differences, [], to);
    }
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

it('keeps native unary integer callbacks and validates each bound signature', () => {
  const unary = read(twice.source);
  assert.equal(lowerNamedActions(unary, 'bash'), unary);
  assert.notEqual(lowerNamedActions(unary, 'objc'), unary);
  const program = read(pairs.source);
  const lowered = lowerNamedActions(program, 'wat');
  const invocation = lowered.functions.at(-1).body.statements[0].value;
  assert.equal(invocation.callee, 'subtract');
  assert.deepEqual(
    invocation.arguments.map((arg) => arg.index.value),
    [0, 1]
  );
  const wrongResult = read(pairs.source);
  wrongResult.functions[0].returnType = 'boolean';
  assert.equal(lowerNamedActions(wrongResult, 'wat'), wrongResult);
  program.functions.at(-1).body.statements[0].value.arguments.pop();
  assert.equal(lowerNamedActions(program, 'wat'), program);
});
