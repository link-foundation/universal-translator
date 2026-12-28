import { it } from 'test-anywhere';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { createTranslator } from '../src/index.js';

const translator = createTranslator();
const source = readFileSync('examples/rattle/identity/src/lib.rt', 'utf8');
const expected = source.replace('    x\n', '    return x;\n');

it('retains Rattle contracts alongside a typed executable body in all routes', () => {
  const tree = translator.toMeta(source, 'rattle');
  assert.equal(tree.functions[0].body.statements[0].kind, 'Return');
  assert.equal(tree.rattle.routines[0].conditions[0].term, 'result ≡ x');
  assert.equal(translator.fromMeta(tree, 'rattle'), expected);
  assert.equal(translator.translate(source, 'rattle', 'rattle'), expected);
  assert.equal(
    translator.translateFragment(source, 'rattle', 'rattle'),
    expected
  );
  assert.equal(
    translator.translatePartial(source, 'rattle', 'rattle').text,
    expected
  );
  tree.rattle.routines[0].conditions[0].term = 'x ≡ result';
  assert.match(
    translator.fromMeta(tree, 'rattle'),
    /ensures \{ x ≡ result \}/u
  );
});

it('preserves ordered clauses with nested terms, named binders and ghost imports', () => {
  const text = `ghost { from A use B };\n${source.replace(
    'ensures',
    'requires { x ≡ x }\n    ghost y { f { "}" } }\n    ensures'
  )}\nfn main() {\n}\n`;
  const output = translator.translate(text, 'rattle', 'rattle');
  assert.match(output, /^ghost \{ from A use B \};\n#\[total\]/u);
  assert.ok(
    output.includes(
      'requires { x ≡ x }\n    ghost y { f { "}" } }\n    ensures'
    )
  );
  assert.ok(output.includes('fn main()'));
});

it('refuses to discard proof obligations or guess malformed ones', () => {
  for (const target of ['rust', 'javascript', 'python']) {
    assert.throws(
      () => translator.translate(source, 'rattle', target),
      /cannot preserve AnTT/u
    );
    assert.throws(
      () => translator.translatePartial(source, 'rattle', target),
      /cannot preserve AnTT/u
    );
  }
  for (const bad of ['{', '{}', '( x )']) {
    assert.throws(
      () =>
        translator.translate(
          source.replace('{ result ≡ x }', bad),
          'rattle',
          'rattle'
        ),
      /Rattle contract/u
    );
  }
  const tree = translator.toMeta(source, 'rattle');
  tree.rattle.routines[0].signature = 'changed';
  assert.throws(
    () => translator.fromMeta(tree, 'rattle'),
    /signature changed/u
  );
});

it('keeps words in strings separate from annotations', () => {
  const text = 'fn main() { println!("ensures {{}}"); }';
  assert.equal(translator.toMeta(text, 'rattle').rattle, undefined);
});
