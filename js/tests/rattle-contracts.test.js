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
    'requires { x ≡ x }\n    ghost y: { f { "}" } }\n    ensures'
  )}\nfn main() {\n}\n`;
  const output = translator.translate(text, 'rattle', 'rattle');
  assert.match(output, /^ghost \{ from A use B \};\n#\[total\]/u);
  assert.ok(
    output.includes(
      'requires { x ≡ x }\n    ghost y: { f { "}" } }\n    ensures'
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

it('keeps prove! goals inside the block where their facts hold', () => {
  const code = readFileSync('examples/rattle/claims/src/lib.rt', 'utf8');
  const tree = translator.toMeta(code, 'rattle');
  const { proofs } = tree.rattle.routines[0];
  assert.deepEqual(
    proofs.map(({ after, term }) => [after, term]),
    [
      ['{;', 'y ≡ args.x'],
      ['{', 'pos 0 <ℤ y'],
    ]
  );
  const output = translator.fromMeta(tree, 'rattle');
  assert.match(
    output,
    /let y: i64 = x;\s*prove! \{ y ≡ args.x \};\s*if y > 0 \{\s*prove! \{ pos 0 <ℤ y \};\s*return y;/u
  );
  assert.deepEqual(translator.toMeta(output, 'rattle').rattle, tree.rattle);
  assert.throws(
    () => translator.translate(code, 'rattle', 'rust'),
    /cannot preserve AnTT/u
  );
  proofs[1].after = ';';
  assert.throws(
    () => translator.fromMeta(tree, 'rattle'),
    /proof position changed/u
  );
});

it('parses consecutive proof statements separately from executable tokens', () => {
  const input =
    'fn value(x: i64) -> i64 { prove! { f { x } }; prove! { x ≡ x }; x }';
  const result = translator.translate(input, 'rattle', 'rattle');
  assert.match(
    result,
    /prove! \{ f \{ x \} \};\s*prove! \{ x ≡ x \};\s*return x;/u
  );
  for (const bad of ['prove! {};', 'prove! { x }', 'let y = prove! { x };']) {
    assert.throws(
      () =>
        translator.toMeta(input.replace('prove! { f { x } };', bad), 'rattle'),
      /Rattle contract/u
    );
  }
});

it('keeps ghost fields with their struct, separate from executable storage', () => {
  const code = readFileSync('examples/rattle/even/src/lib.rt', 'utf8');
  const tree = translator.toMeta(code, 'rattle');
  const [structure] = tree.rattle.structures;
  assert.equal(structure.name, 'Even');
  assert.equal(structure.fields[0].spelling, 'u8');
  assert.deepEqual(structure.fields[1], {
    kind: 'RattleGhostField',
    name: 'even',
    term: 'n % 2 ≡ 0',
  });
  assert.equal(translator.fromMeta(tree, 'rattle'), code);
  structure.fields[1].term = '0 ≡ n % 2';
  assert.equal(
    translator.fromMeta(tree, 'rattle'),
    code.replace('n % 2 ≡ 0', '0 ≡ n % 2')
  );
  assert.throws(
    () => translator.translate(code, 'rattle', 'rust'),
    /cannot preserve AnTT/u
  );
});

it('checks fields before removing a Rattle declaration from runtime code', () => {
  const declaration =
    '#[derive(Drop)] pub struct Data { pub x: u8, ghost valid: { f { x } } }';
  const tree = translator.toMeta(`${declaration}\n${source}`, 'rattle');
  const out = translator.fromMeta(tree, 'rattle');
  assert.match(out, /pub x: u8,\s*ghost valid: \{ f \{ x \} \},/u);
  assert.deepEqual(translator.toMeta(out, 'rattle').rattle, tree.rattle);
  for (const bad of [
    'x: u8 x: u8',
    'ghost x: {}',
    'x: u8, ghost x: { x }',
    'ghost x: u8',
    'x:',
  ]) {
    assert.throws(
      () =>
        translator.toMeta(
          `struct Data { ${bad}, ghost proof: { x } }`,
          'rattle'
        ),
      /Rattle contract/u
    );
  }
});

it('reads generic Rattle type arguments and fixed array lengths independently of proofs', () => {
  const code = readFileSync('examples/rattle/block/src/lib.rt', 'utf8');
  const tree = translator.toMeta(code, 'rattle');
  const [block] = tree.rattle.structures;
  assert.equal(block.parameters[0].name, 'T');
  const { fieldType } = block.fields[0];
  assert.equal(fieldType.kind, 'RattleArrayType');
  assert.equal(fieldType.size, '128');
  assert.equal(fieldType.element.name, 'T');
  assert.equal(translator.fromMeta(tree, 'rattle'), code);
  fieldType.size = '256';
  assert.equal(
    translator.fromMeta(tree, 'rattle'),
    code.replace('; 128', '; 256')
  );
  const pair = code
    .replace('Block<T>', 'Block<T, U>')
    .replace('[T;', '[std::slot::Slot<Pair<T, U>>;');
  const nested = translator.toMeta(pair, 'rattle');
  const element = nested.rattle.structures[0].fields[0].fieldType.element;
  assert.equal(element.name, 'std::slot::Slot');
  assert.equal(element.arguments[0].arguments[1].name, 'U');
  assert.equal(translator.fromMeta(nested, 'rattle'), pair);
  for (const invalid of [
    '[T; ]',
    '[T; 12 8]',
    '[T; 8',
    'Slot<>',
    'Pair<T U>',
    'Slot<T',
  ]) {
    assert.throws(
      () => translator.toMeta(code.replace('[T; 128]', invalid), 'rattle'),
      /Rattle contract/u
    );
  }
  assert.throws(
    () => translator.toMeta(code.replace('Block<T>', 'Block<T, T>'), 'rattle'),
    /duplicate type parameter/u
  );
});

it('keeps verified runtime cfg attributes out of proof metadata', () => {
  const input = 'console.log(Math.floor(Math.random() * 20));';
  const output = translator.translate(input, 'javascript', 'rattle');
  assert.match(output, /#\[cfg\(ut_replay_random\)\]/u);
  const tree = translator.toMeta(output, 'rattle');
  assert.equal(tree.rattle, undefined);
  assert.match(translator.fromMeta(tree, 'javascript'), /Math\.random\(\)/u);
  const changed = output.replace('word >> 30', 'word >> 29');
  assert.notEqual(changed, output);
  // Local foreign functions are valid native items. An edited helper must
  // stay native, including the edited expression, and cannot become Math.random.
  const edited = translator.toMeta(changed, 'rattle');
  assert.ok(edited.rattle);
  assert.ok(
    translator
      .fromMeta(edited, 'rattle', { from: 'rattle' })
      .includes('word >> 29')
  );
  assert.throws(
    () => translator.fromMeta(edited, 'javascript'),
    /cannot preserve/u
  );
});

it('retains associated ghost types, their definitions and constructor values', () => {
  const code = readFileSync('examples/rattle/model/src/lib.rt', 'utf8');
  const tree = translator.toMeta(code, 'rattle');
  const [trait, counter, definition, impl] = tree.rattle.structures;
  assert.equal(trait.members[0].term, 'Self → ℕ');
  assert.equal(counter.fields[1].name, 'bounded');
  assert.equal(definition.traitType.name, 'Score');
  assert.equal(definition.members[0].term, 'λ counter. counter.count');
  assert.equal(impl.owner.name, 'Counter');
  const [start] = impl.members;
  assert.equal(start.attributes, '#[total] pub');
  assert.equal(start.conditions[0].term, 'result.count ≡ 1');
  assert.equal(start.body.fields[0].value, '1');
  assert.equal(translator.fromMeta(tree, 'rattle'), code);
  assert.throws(() => translator.fromMeta(tree, 'rust'), /cannot preserve/u);
  start.conditions[0].term = 'result.count ≡ 2';
  start.body.fields[0].value = '2';
  assert.equal(
    translator.fromMeta(tree, 'rattle'),
    code.replace('≡ 1', '≡ 2').replace('count: 1', 'count: 2')
  );
  for (const invalid of [
    code.replace('ghost value:', 'ghost value ='),
    code.replace('ghost value =', 'ghost value: ='),
    code.replace('ℕ };', 'ℕ }'),
    code.replace('ℕ };', 'ℕ }; ghost value: { ℕ };'),
    code.replace('count: 1', 'count: 1, count: 2'),
    code.replace('count: 1', 'count: 1 +'),
    code.replace('Counter { count: 1 }', 'self.count'),
  ]) {
    assert.throws(
      () => translator.toMeta(invalid, 'rattle'),
      /Rattle contract/u
    );
  }
});

it('reads plain Rattle types and methods without requiring proof clauses', () => {
  const code = readFileSync('examples/rattle/score/src/lib.rt', 'utf8');
  const tree = translator.toMeta(code, 'rattle');
  const [trait, card, impl] = tree.rattle.structures;
  assert.equal(trait.members[0].name, 'score');
  assert.equal(card.fields[0].name, 'rank');
  assert.equal(impl.members[0].body.name, 'rank');
  assert.equal(translator.fromMeta(tree, 'rattle'), code);
  for (const item of [trait, card, impl]) {
    tree.rattle.structures = [item];
    const single = translator.fromMeta(tree, 'rattle');
    assert.deepEqual(translator.toMeta(single, 'rattle').rattle.structures, [
      item,
    ]);
  }
});

it('preserves Rattle trait signatures and projections on generic implementations', () => {
  const code = `trait Score {
    ghost value: { Self → ℕ };
    fn score(&self) -> u8
        ensures { result ≡ value self.now };
}
impl<T> Score for Card<T> {
    ghost value = { λ card. card.rank };
    fn score(&self) -> u8 {
        self.rank
    }
}
`;
  const tree = translator.toMeta(code, 'rattle');
  const [trait, impl] = tree.rattle.structures;
  assert.equal(trait.members[1].body, undefined);
  assert.equal(impl.parameters[0].name, 'T');
  assert.equal(impl.members[1].body.name, 'rank');
  assert.equal(translator.fromMeta(tree, 'rattle'), code);
});

it('keeps proof parameters out of a narrow integer routine signature', () => {
  const code = readFileSync('examples/rattle/limit/src/lib.rt', 'utf8');
  const tree = translator.toMeta(code, 'rattle');
  assert.deepEqual(
    tree.functions[0].parameters.map(({ name }) => name),
    ['x']
  );
  const [routine] = tree.rattle.routines;
  assert.deepEqual(routine.integerTypes, ['u8', 'u8']);
  assert.equal(routine.conditions[0].binder, 'limit');
  assert.equal(
    translator.fromMeta(tree, 'rattle'),
    code.replace('    x\n', '    return x;\n')
  );
  routine.integerTypes[0] = 'i32';
  assert.throws(
    () => translator.fromMeta(tree, 'rattle'),
    /signature changed/u
  );
  for (const invalid of [
    'ghost limit',
    'ghost',
    'ghost* limit:',
    'always* limit',
  ]) {
    assert.throws(
      () => translator.toMeta(code.replace('ghost limit:', invalid), 'rattle'),
      /Rattle contract/u
    );
  }
});

it('distinguishes starred memory contracts from named and quoted clauses', () => {
  const clauses =
    'requires* before { region x }\n    ensures* { region result }\n    for "entry" { x ≡ x }';
  const code = source.replace('ensures { result ≡ x }', clauses);
  const tree = translator.toMeta(code, 'rattle');
  const items = tree.rattle.routines[0].conditions;
  assert.deepEqual(
    items.map(({ starred }) => starred),
    [true, true, false]
  );
  assert.equal(items[2].binder, '"entry"');
  assert.equal(
    translator.fromMeta(tree, 'rattle'),
    code.replace('    x\n', '    return x;\n')
  );
});

it('retains executable imports independently of ghost imports and contract declarations', () => {
  const model = readFileSync('examples/rattle/model/src/lib.rt', 'utf8');
  const alias = 'use crate::Score as Points;';
  const input = `${alias}\n${model.replace('impl Score', 'impl Points')}`;
  const meta = translator.toMeta(input, 'rattle');
  assert.deepEqual(meta.imports, [alias.slice(0, -1)]);
  assert.equal(translator.fromMeta(meta, 'rattle'), input);
  assert.equal(translator.translate(input, 'rattle', 'rattle'), input);
  const paths =
    'use std::marker::Model;\npub use crate::{\n  Score as Points, sub::{self, *},\n};\n';
  const output = translator.translate(paths + source, 'rattle', 'rattle');
  assert.equal(
    output,
    `use std::marker::Model;\npub use crate::{Score as Points, sub::{self, *}};\n${expected}`
  );
  for (const bad of [
    'use crate::;',
    'use crate::{x y};',
    'pub use crate::A as ;',
    'use A',
  ]) {
    assert.throws(
      () => translator.toMeta(`${bad}\n${source}`, 'rattle'),
      /Expected/u
    );
  }
});

it('keeps a borrowed Rattle slice and lets the result constrain the counter', () => {
  const readings = readFileSync('examples/rattle/readings/src/lib.rt', 'utf8');
  for (const width of ['', ': usize']) {
    const input = readings.replace('let mut count', `let mut count${width}`);
    const meta = translator.toMeta(input, 'rattle');
    assert.equal(
      meta.rattle.routines[0].locals[0].width,
      width ? 'usize' : 'infer'
    );
    assert.equal(
      translator.fromMeta(meta, 'rattle'),
      input
        .replace('#[total]\n', '#[total] ')
        .replace('    count\n', '    return count;\n')
    );
    meta.rattle.routines[0].locals[0].width = 'u32; break';
    assert.throws(
      () => translator.fromMeta(meta, 'rattle'),
      /local integer width/u
    );
  }
});

it('tracks field updates and nested calls in a contracted Stack method', () => {
  const code = readFileSync('examples/rattle/stack/src/lib.rt', 'utf8');
  const tree = translator.toMeta(code, 'rattle');
  const [pop] = tree.rattle.structures[2].members;
  assert.equal(pop.receiver, '&mut self');
  assert.equal(pop.updates[0].operator, '-=');
  assert.equal(pop.updates[0].value.value, '1');
  assert.equal(pop.body.name, 'take');
  assert.equal(pop.body.object.array.name, 'slots');
  assert.equal(pop.body.object.index.name, 'len');
  assert.equal(translator.fromMeta(tree, 'rattle'), code);
  pop.body.object.index.name = 'head';
  pop.updates[0].value.value = '2';
  assert.equal(
    translator.fromMeta(tree, 'rattle'),
    code.replace('[self.len]', '[self.head]').replace('-= 1;', '-= 2;')
  );
  for (const invalid of [
    code.replace('&mut self', '&self'),
    code.replace('1;', '1'),
    code.replace('[self.len]', '[self.len'),
    code.replace('take()', 'take(other)'),
    code.replace('take()', 'take(1 2)'),
    code.replace('take()', `take()${'.next()'.repeat(65)}`),
  ]) {
    assert.throws(
      () => translator.toMeta(invalid, 'rattle'),
      /Rattle contract/u
    );
  }
});

it('preserves typed method parameters, constructor shorthand and multiple writes', () => {
  const code = readFileSync('examples/rattle/stack/src/lib.rt', 'utf8')
    .replace('pop(&mut self)', 'swap(&mut self, next: usize, item: T)')
    .replace('self.len -= 1;', 'self.len = next;\n        self.len += 1;')
    .replace('take()', 'replace(item, self.len)');
  const model = readFileSync('examples/rattle/model/src/lib.rt', 'utf8')
    .replace('start()', 'start(count: u8)')
    .replace('count: 1', 'count');
  for (const source of [
    readFileSync('examples/rattle/counter/src/lib.rt', 'utf8'),
    code,
    model,
    model.replace('{ count }', '{ count: count }'),
  ]) {
    const tree = translator.toMeta(source, 'rattle');
    assert.equal(translator.fromMeta(tree, 'rattle'), source);
  }
  for (const invalid of [
    code.replace('item: T', 'next: T'),
    model.replace('count: u8)', 'size: u8)'),
  ]) {
    assert.throws(
      () => translator.toMeta(invalid, 'rattle'),
      /Rattle contract/u
    );
  }
});

it('preserves unit methods, consuming receivers and ordered indexed writes', () => {
  const counter = readFileSync('examples/rattle/counter/src/lib.rt', 'utf8');
  const stack = readFileSync(
    'examples/rattle/stack/src/lib.rt',
    'utf8'
  ).replace(
    'self.len -= 1;',
    'self.slots[self.len].check();\n        self.slots[self.len] = self.slots[0];\n        self.len -= 1;'
  );
  const trait =
    'pub trait Reset {\n    fn reset(&mut self)\n        ensures { self.new.count ≡ 0 };\n}\n';
  for (const input of [counter, stack, trait]) {
    const tree = translator.toMeta(input, 'rattle');
    assert.equal(translator.fromMeta(tree, 'rattle'), input);
  }
  const [, , reset, identity] = translator.toMeta(counter, 'rattle').rattle
    .structures[1].members;
  assert.equal(reset.result, undefined);
  assert.equal(reset.body.kind, 'RattleUnit');
  assert.equal(identity.receiver, 'self');
  assert.equal(identity.body.name, 'self');
  const [call, write, decrement] = translator.toMeta(stack, 'rattle').rattle
    .structures[2].members[0].updates;
  assert.equal(call.kind, 'Evaluate');
  assert.equal(call.expression.name, 'check');
  assert.equal(write.target.kind, 'Index');
  assert.equal(write.target.array.name, 'slots');
  assert.equal(write.target.index.name, 'len');
  assert.equal(write.value.index.value, '0');
  assert.equal(decrement.target.name, 'len');
  for (const invalid of [
    stack.replace('&mut self', '&self'),
    stack.replace('self.slots[self.len] =', 'self.get().item ='),
    stack.replace('self.slots[self.len].take()', ''),
    counter.replace('reset(&mut self)', 'reset(&mut self) -> u8'),
    counter.replace('self.count = 0;', 'self.count'),
  ]) {
    assert.throws(
      () => translator.toMeta(invalid, 'rattle'),
      /Rattle contract/u
    );
  }
});

it('distinguishes shared, mutable and pinned borrows of nested places', () => {
  const counter = readFileSync('examples/rattle/counter/src/lib.rt', 'utf8');
  const code = counter
    .replaceAll('&mut', '&pin mut')
    .replaceAll('&self', '&pin const self')
    .replaceAll('&u8', '&pin const u8');
  const slices = counter
    .replace('get(&self) -> &u8', 'get(&self, data: &[u8]) -> &u8')
    .replace('&self.count', '&data[0]');
  for (const input of [counter, code, slices]) {
    const tree = translator.toMeta(input, 'rattle');
    const [, , , , get, mutable] = tree.rattle.structures[1].members;
    assert.equal(get.result.kind, 'RattleReferenceType');
    assert.equal(get.result.element.name, 'u8');
    assert.equal(get.body.kind, 'RattleBorrow');
    assert.equal(get.body.mode, input === code ? '&pin const' : '&');
    assert.equal(mutable.result.mode, input === code ? '&pin mut' : '&mut');
    assert.equal(mutable.body.target.name, 'count');
    if (input === slices) {
      assert.equal(get.parameters[0].fieldType.element.kind, 'RattleSliceType');
      assert.equal(get.body.target.array.name, 'data');
    }
    assert.equal(translator.fromMeta(tree, 'rattle'), input);
  }
  for (const bad of [
    code.replace('&pin mut self', '&pin self'),
    slices.replace('&[u8]', '&[u8'),
    counter.replace('&self.count', '&unknown.count'),
    counter.replace('&mut self.count', `${'&'.repeat(65)}self.count`),
  ]) {
    assert.throws(() => translator.toMeta(bad, 'rattle'), /Rattle contract/u);
  }
});

it('keeps crate defaults ahead of imports and separate from item overrides', () => {
  const prefix = '#![dialect(Rust)]\n#![total(derives)]\n';
  const item =
    'use std::marker::Model;\n#[partial] fn identity(x: i64) -> i64 {\n    return x;\n}\n';
  const tree = translator.toMeta(prefix + item, 'rattle');
  const attrs = tree.rattle.crateAttributes;
  assert.deepEqual(
    attrs.map((a) => a.name),
    ['dialect', 'total']
  );
  assert.deepEqual(attrs[1].arguments, ['derives']);
  assert.equal(translator.fromMeta(tree, 'rattle'), prefix + item);
  attrs[1].arguments = [];
  assert.equal(
    translator.fromMeta(tree, 'rattle'),
    prefix.replace('(derives)', '') + item
  );
  const bare = '#![total]\nfn main() {\n}\n';
  assert.equal(translator.translate(bare, 'rattle', 'rattle'), bare);
  assert.throws(
    () => translator.translate(bare, 'rattle', 'rust'),
    /cannot preserve/u
  );
  for (const invalid of [
    '#![total(,)]',
    '#![targets("x")',
    '#![dialect(Rust))]',
    'use std::marker::Model;\n#![total]',
  ]) {
    assert.throws(() =>
      translator.toMeta(`${invalid}\nfn main() {}`, 'rattle')
    );
  }
});

it('retains Rattle modules, re-exports and explicit entry points', () => {
  const path = 'examples/rattle/metrics/src';
  for (const unit of ['lib', 'sample']) {
    const code = readFileSync(`${path}/${unit}.rt`, 'utf8');
    assert.equal(translator.translate(code, 'rattle', 'rattle'), code);
  }
  for (const code of [
    'pub mod sample;\n',
    '//! Library\npub mod sample;\n',
    '// License\n//! Entry point\nmod sample;\nfn main() {\n}\n',
    'mod sample;\npub use sample::Sample;\n',
    'mod sample;\nfn main() {\n}\n',
  ]) {
    const tree = translator.toMeta(code, 'rattle');
    assert.equal(translator.fromMeta(tree, 'rattle'), code);
  }
  for (const broken of ['pub mod ;', 'mod sample', 'mod sample::Child;']) {
    assert.throws(() => translator.toMeta(broken, 'rattle'));
  }
});

it('keeps private libraries distinct from an explicit empty entry point', () => {
  const helper = 'fn local(x: i64) -> i64 {\n    return x;\n}\n';
  for (const code of [
    helper,
    'use sample::Sample;\n',
    `${helper}\nfn main() {\n}\n`,
  ]) {
    const tree = translator.toMeta(code, 'rattle');
    assert.equal(translator.fromMeta(tree, 'rattle'), code);
    assert.equal(translator.translate(code, 'rattle', 'rattle'), code);
  }
  assert.match(translator.translate(helper, 'rattle', 'rust'), /fn local\(/u);
});

it('keeps method generics separate from value parameters and receiver types', () => {
  const code = readFileSync('examples/rattle/relay/src/lib.rt', 'utf8');
  const tree = translator.toMeta(code, 'rattle');
  const [trait, , impl, inherent] = tree.rattle.structures;
  for (const node of [trait, impl, inherent]) {
    const [method] = node.members;
    assert.equal(method.typeParameters[0].name, 'T');
    assert.equal(method.parameters[0].name, 'value');
    assert.equal(method.result.name, 'T');
  }
  assert.equal(translator.fromMeta(tree, 'rattle'), code);
  const [bound] = inherent.members[0].typeParameters[0].bounds;
  assert.equal(bound.traitType.name, 'Keep');
  bound.traitType.name = 'crate::Keep';
  assert.equal(
    translator.fromMeta(tree, 'rattle'),
    code.replace('T: Keep', 'T: crate::Keep')
  );
});

it('retains ordered, qualified and relaxed trait bounds', () => {
  const code = `pub struct Slot<T: a::View<u8> + ?Sized> {
    value: T,
}
impl<T: a::View<u8> + ?Sized> Slot<T> {
    pub fn pass<U: From<T> + Copy>(&self, value: U) -> U {
        value
    }
}
`;
  const tree = translator.toMeta(code, 'rattle');
  assert.equal(
    tree.rattle.structures[0].parameters[0].bounds[1].mode,
    'relaxed'
  );
  assert.equal(translator.fromMeta(tree, 'rattle'), code);
  for (const invalid of [
    'U, U',
    'U:',
    'U: + Copy',
    'U: From<T> +',
    'U: &Copy',
    'U: ?',
  ]) {
    assert.throws(
      () =>
        translator.toMeta(code.replace('U: From<T> + Copy', invalid), 'rattle'),
      /Rattle contract/u
    );
  }
});

it('distinguishes unit, tuple and named structs, including positional updates', () => {
  const code = readFileSync('examples/rattle/pair/src/lib.rt', 'utf8');
  const tree = translator.toMeta(code, 'rattle');
  const [unit, tuple, impl] = tree.rattle.structures;
  assert.equal(unit.shape, 'unit');
  assert.equal(tuple.shape, 'tuple');
  assert.deepEqual(
    tuple.fields.map((f) => [f.name, f.visibility, f.spelling]),
    [
      ['0', 'pub', 'u8'],
      ['1', '', 'u8'],
    ]
  );
  const [create, first] = impl.members;
  assert.equal(create.body.name, 'Self');
  assert.deepEqual(
    create.body.arguments.map((arg) => arg.name),
    ['left', 'right']
  );
  assert.equal(first.body.name, '0');
  assert.equal(translator.fromMeta(tree, 'rattle'), code);
  first.body.name = '1';
  assert.equal(
    translator.fromMeta(tree, 'rattle'),
    code.replace('self.0', 'self.1')
  );
  tuple.fields.reverse();
  assert.throws(() => translator.fromMeta(tree, 'rattle'), /positional field/u);
});

it('preserves zero-field forms, nested tuple types and qualified constructors', () => {
  const code = `struct Unit;
struct Empty();
struct Named {
}
pub struct Shelf<T>(pub Box<T>);
impl<T> Shelf<T> {
    pub fn new(value: T) -> Self {
        Self(Box::new(value))
    }
}
`;
  assert.equal(translator.translate(code, 'rattle', 'rattle'), code);
  for (const bad of [
    'struct Broken(u8)',
    'struct Broken(pub);',
    'struct Broken(u8 u8);',
    'struct Broken(u8,,);',
    'impl Pair { fn get(&self) -> u8 { self.00 } }',
    'impl Pair { fn get(&self) -> u8 { self.0() } }',
    'impl Pair { fn get(&self) -> Self { Self(unknown) } }',
  ]) {
    assert.throws(() => translator.toMeta(bad, 'rattle'), /Rattle contract/u);
  }
});

it('keeps file and doc comments with native declarations in Rattle libraries', () => {
  const code = `// License
//! File docs
#![dialect(Rust)]
/* Logical symbols */
ghost { from A use B };
/// Unit marker
pub struct Mark;
/** Type
 * description */
struct Id(u16);
`;
  const tree = translator.toMeta(code, 'rattle');
  assert.equal(tree.main.statements.length, 0);
  assert.equal(
    tree.rattle.crateAttributes[0].leadingComments[1].text,
    '! File docs'
  );
  assert.equal(tree.rattle.ghosts[0].leadingComments[0].block, true);
  assert.equal(translator.fromMeta(tree, 'rattle'), code);
  assert.equal(translator.translate(code, 'rattle', 'rattle'), code);
  assert.equal(
    translator.translate('// License\nstruct Tag;\n', 'rattle', 'rattle'),
    '// License\nstruct Tag;\n'
  );
});

it('keeps the u8 exit status of Rattle main, including an explicit zero', () => {
  const code = readFileSync('examples/rattle/status/src/main.rt', 'utf8');
  const tree = translator.toMeta(code, 'rattle');
  assert.equal(tree.main.returnType, 'integer');
  assert.equal(tree.main.statements[0].kind, 'Return');
  assert.equal(
    translator.fromMeta(tree, 'rattle'),
    code.replace('    status()', '    return status();')
  );
  for (const prefix of ['', '#![dialect(Rust)]\n']) {
    const src = `${prefix}fn main() -> u8 {\n    return 0;\n}\n`;
    assert.equal(translator.translate(src, 'rattle', 'rattle'), src);
    assert.throws(
      () => translator.toMeta(src.replace('-> u8', '-> i64'), 'rattle'),
      /main must return u8/u
    );
  }
});

it('binds Rattle numeric casts between unary and product and retains each target', () => {
  const source = '#![dialect(Rust)]\nfn main() -> u8 { 2 * -1 as u32 as u8 }';
  const tree = translator.toMeta(source, 'rattle');
  const product = tree.main.statements[0].value;
  assert.equal(product.operator, 'multiply');
  assert.equal(product.right.castType, 'u8');
  assert.equal(product.right.operand.castType, 'u32');
  assert.equal(product.right.operand.operand.value, -1);
  assert.equal(
    translator.fromMeta(tree, 'rattle'),
    '#![dialect(Rust)]\nfn main() -> u8 {\n    return 2 * (((-1) as u32) as u8);\n}\n'
  );
  for (const target of ['u8', 'f64', 'f32']) {
    const code = `#![dialect(Rust)]\nfn narrow(x: i16) -> ${target} {\n    return ((x + 1) as ${target});\n}\n`;
    assert.equal(translator.translate(code, 'rattle', 'rattle'), code);
  }
  assert.throws(
    () => translator.toMeta(source.replace('as u8', 'as Unknown'), 'rattle'),
    /Unsupported Rattle conversion/u
  );
});

it('preserves borrowed array arguments and the slice types that receive them', () => {
  for (const [type, literal] of [
    ['&[u8]', '&[1, 2]'],
    ['&mut [i64]', '&mut [0; 3]'],
    ['&[i64]', '&[]'],
    ['&[f64]', '&[1.5]'],
  ]) {
    const input = `#![dialect(Rust)]
fn get(data: ${type}, pos: usize) -> ${type.slice(type.indexOf('[') + 1, -1)} { data[pos] }
fn main() -> u8 { get(${literal}, 2) as u8 }`;
    const tree = translator.toMeta(input, 'rattle');
    const borrow = tree.main.statements[0].value.operand.arguments[0];
    assert.equal(borrow.kind, 'RustBorrow');
    assert.equal(Boolean(borrow.mutable), type.startsWith('&mut'));
    const output = translator.fromMeta(tree, 'rattle');
    assert.ok(output.includes(`get(data: ${type}, pos: usize)`), output);
    assert.ok(output.includes(`get(${literal}, 2)`), output);
    assert.equal(translator.translate(output, 'rattle', 'rattle'), output);
  }
});

it('keeps portable Rattle numeric slice calls available across languages', () => {
  const input =
    'fn first(items: &[i64]) -> i64 { items[0] } fn main() { first(&[1, 2]); }';
  const go = translator.translate(input, 'rattle', 'go');
  assert.ok(go.includes('func first(items []int) int'));
  assert.ok(go.includes('first([]int{1, 2})'));
});

it('retains both bounds and the borrow on Rattle slice results', () => {
  for (const range of [
    'start..',
    '..',
    '..start',
    '..=start',
    '0..=start',
    '0..start',
  ]) {
    const input = `#![dialect(Rust)]
fn rest(bytes: &[u8], start: usize) -> &[u8] { &bytes[${range}] }
fn main() -> u8 { rest(&[1, 2], 3).len() as u8 }`;
    const tree = translator.toMeta(input, 'rattle');
    const borrow = tree.functions[0].body.statements[0].value;
    assert.equal(borrow.kind, 'RustBorrow');
    assert.equal(borrow.operand.kind, 'RattleSlice');
    assert.equal(Boolean(borrow.operand.inclusive), range.includes('='));
    const output = translator.fromMeta(tree, 'rattle');
    assert.ok(
      output.includes(`-> &[u8] {\n    return &bytes[${range}];`),
      output
    );
    assert.ok(output.includes('rest(&[1, 2], 3).len() as u8'), output);
    assert.equal(translator.translate(output, 'rattle', 'rattle'), output);
  }
  assert.throws(() =>
    translator.toMeta('fn rest(x: &[u8]) -> &[u8] { &x[..=] }', 'rattle')
  );
});

it('keeps associated types and crate documentation on generic free functions', () => {
  const prefix = '//! Arithmetic\nuse core::ops::Mul;\n';
  const header = 'fn square<T: Copy + Mul<Output = T>>(value: T) -> T';
  const input = `${prefix}${header} { value * value } fn main() -> u8 { square(16) }`;
  const tree = translator.toMeta(input, 'rattle');
  const [type] = tree.rattle.routines[0].typeParameters;
  const [binding] = type.bounds[1].traitType.arguments;
  assert.equal(binding.kind, 'RattleTypeBinding');
  assert.equal(binding.name, 'Output');
  assert.equal(binding.value.name, 'T');
  const output = translator.fromMeta(tree, 'rattle');
  assert.ok(output.startsWith(prefix + header), output);
  assert.ok(output.includes('return value * value;'), output);
  assert.equal(translator.translate(output, 'rattle', 'rattle'), output);
  binding.value.name = 'U';
  assert.throws(
    () => translator.fromMeta(tree, 'rattle'),
    /signature changed/u
  );
  const other = translator.toMeta(
    `${input} fn other(x: T) -> T { x }`,
    'rattle'
  );
  assert.throws(
    () => translator.fromMeta(other, 'rattle'),
    /non-scalar-or-array-program/u
  );
  const native = translator.fromMeta(other, 'rattle', { from: 'rattle' });
  assert.ok(native.includes('fn other(x: T) -> T'), native);
});

it('retains reads and writes through qualified Rattle slice functions', () => {
  const input = `use core::ops::{Index, IndexMut};
fn get(b: &[u8], i: usize) -> u8 { *<[u8]>::index(b, i) }
fn clear(b: &mut [u8], i: usize) { *<[u8]>::index_mut(b, i) = 0; }
fn main() -> u8 { clear(&mut [1, 2], 0); get(&[1, 2], 1) }`;
  const tree = translator.toMeta(input, 'rattle');
  const write = tree.functions[1].body.statements[0];
  assert.equal(write.kind, 'RattleStore');
  assert.equal(write.target.kind, 'RattleDeref');
  assert.equal(write.target.operand.method, 'index_mut');
  assert.equal(write.target.operand.elementType, 'u8');
  const output = translator.fromMeta(tree, 'rattle');
  assert.ok(output.includes('return *<[u8]>::index(b, i);'), output);
  assert.ok(output.includes('*<[u8]>::index_mut(b, i) = 0;'), output);
  assert.equal(translator.translate(output, 'rattle', 'rattle'), output);
});

it('keeps qualified slice spellings in comments and strings portable', () => {
  const input =
    '// <[u8]>::index(b, i)\nfn main() { println!("<[u8]>::index_mut(b, i)"); }';
  assert.equal(translator.toMeta(input, 'rattle').rattle, undefined);
  const go = translator.translate(input, 'rattle', 'go');
  assert.ok(go.includes('// <[u8]>::index(b, i)'));
  assert.ok(go.includes('fmt.Println("<[u8]>::index_mut(b, i)")'));
});

it('preserves unit values, mutable borrows and repeated discarded calls', () => {
  const input = `#![dialect(Rust)]
fn main() -> u8 {
  let mut future = ready(());
  let mut context = Context::from_waker(Waker::noop());
  let _ = future.poll(&mut context);
  let _ = future.poll(&mut context);
  let _ = future.inspect(&context);
  0
}`;
  const tree = translator.toMeta(input, 'rattle');
  const discard = tree.main.statements[2];
  assert.equal(discard.kind, 'RattleDiscard');
  assert.equal(discard.value.receiver.name, 'future');
  assert.equal(discard.value.arguments[0].mutable, true);
  assert.ok(
    translator
      .fromMeta(tree, 'rattle')
      .includes('let _ = future.inspect(&context);')
  );
  const output = translator.fromMeta(tree, 'rattle');
  assert.ok(output.includes('let mut future = ready(());'), output);
  assert.ok(
    output.includes('let mut context = Context::from_waker(Waker::noop());'),
    output
  );
  assert.equal(
    output.split('let _ = future.poll(&mut context);').length,
    3,
    output
  );
  assert.equal(translator.translate(output, 'rattle', 'rattle'), output);
});

it('keeps macro arms separate from the calling module dialect', () => {
  const source = `/// A macro with a second, unused arm
macro_rules! next {
  ($value:expr) => { $value + 1 };
  ($a:ident, $($b:expr),*) => { call!("]", $a, $($b),*) }
}
mod ported {
  #![dialect(Rust)]
  writers::discarder!(discard);
  pub fn next(value: u8) -> u8 { next!(value) }
}
fn main() -> u8 { ported::next(255) }`;
  const tree = translator.toMeta(source, 'rattle');
  const [macro, module] = tree.rattle.structures;
  assert.equal(macro.arms.length, 2);
  assert.equal(macro.arms[0].matcher.join(''), '($value:expr)');
  assert.equal(module.crateAttributes[0].name, 'dialect');
  assert.equal(module.members[1].body.macro, true);
  const output = translator.fromMeta(tree, 'rattle');
  for (const part of [
    '/// A macro',
    'call!("]", $a, $($b),*)',
    'writers::discarder!(discard);',
    'next!(value)',
    'ported::next(255)',
  ]) {
    assert.ok(output.includes(part), output);
  }
  assert.equal(translator.translate(output, 'rattle', 'rattle'), output);
  assert.throws(() => translator.fromMeta(tree, 'go'), /cannot preserve/u);
  for (const bad of [
    '(a] => {}',
    '(a) => { [ }',
    '(a) { 1 }',
    '(a) => { 1 } (b) => { 2 }',
  ]) {
    assert.throws(
      () => translator.toMeta(`macro_rules! next { ${bad} }`, 'rattle'),
      /invalid macro/u
    );
  }
});

it('retains standalone macro items without a synthetic main or foreign syntax', () => {
  const items = [
    'writers::hello!(foo);',
    'items![1, [2, 3]];',
    'thread_local!{ static TABLE: RefCell<Table> = RefCell::default(); }',
    'macros::println!{ "x" };',
  ];
  const input = items.join('\n');
  const tree = translator.toMeta(input, 'rattle');
  assert.deepEqual(
    tree.rattle.structures.map((item) => item.terminated),
    [true, true, false, true]
  );
  assert.equal(translator.fromMeta(tree, 'rattle').trim(), input);
  for (const code of [
    input,
    'fn main() { assert!(true); }',
    'fn main() -> u8 { a::test!(3) }',
  ]) {
    assert.throws(
      () => translator.translate(code, 'rattle', 'go', { allOrNothing: true }),
      /cannot preserve/u
    );
  }
  for (const code of ['m![x]', 'm!(x)', 'm![(x];']) {
    assert.throws(() => translator.toMeta(code, 'rattle'), /invalid macro/u);
  }
  const portable = 'fn main() { /* assert!(false); */ println!("test!(3)"); }';
  assert.match(
    translator.translate(portable, 'rattle', 'go'),
    /fmt\.Println\("test!\(3\)"\)/u
  );
});

it('keeps associated types and supertrait bindings editable on both sides of an implementation', () => {
  const code = readFileSync('examples/rattle/source/src/lib.rt', 'utf8');
  const tree = translator.toMeta(code, 'rattle');
  const [, , sourceTrait, reader, , impl] = tree.rattle.structures;
  const [item] = sourceTrait.members;
  assert.equal(item.kind, 'RattleAssociatedType');
  assert.equal(item.bounds[0].traitType.name, 'Byte');
  assert.equal(item.leadingComments[0].text, '/ The type supplied by read.');
  const binding = reader.bounds[0].traitType.arguments[0];
  assert.equal(binding.name, 'Item');
  assert.equal(impl.members[0].value.name, 'u8');
  assert.equal(translator.fromMeta(tree, 'rattle'), code);
  binding.value.name = 'u16';
  impl.members[0].value.name = 'u16';
  assert.equal(
    translator.fromMeta(tree, 'rattle'),
    code.replaceAll('Item = u8', 'Item = u16')
  );
  item.value = impl.members[0].value;
  assert.throws(() => translator.fromMeta(tree, 'rattle'), /associated type/);
});

it('rejects misplaced, incomplete or duplicate associated type declarations', () => {
  for (const code of [
    'trait Source { type Item = u8; }',
    'trait Source { type Item: ; }',
    'trait Source: A + { type Item; }',
    'trait Source { type Item; type Item; }',
    'impl Source for Stream { type Item; }',
    'impl Source for Stream { type Item = u8 }',
  ]) {
    assert.throws(() => translator.toMeta(code, 'rattle'), /Rattle contract/);
  }
});

it('preserves nested explicit type arguments on Rattle functions and methods', () => {
  const code = (value) => `pub fn one(items: u8) -> u8
    ensures { result ≡ 1 }
{
    return ${value};
}
`;
  for (const value of [
    'convert::<>(items)',
    'Ok::<u8, u8>(1).unwrap()',
    'a::make::<a::Pair<u8, Vec<u8>>>(items)',
    'items.get::<&[u8], [u8; 3]>(2)',
  ]) {
    assert.equal(
      translator.translate(code(value), 'rattle', 'rattle'),
      code(value)
    );
  }
  const tree = translator.toMeta(code('convert::<u8>(items)'), 'rattle');
  const call = tree.functions[0].body.statements[0].value;
  assert.equal(call.kind, 'RattleGenericCall');
  call.typeArguments[0].name = 'u16';
  assert.equal(
    translator.fromMeta(tree, 'rattle'),
    code('convert::<u16>(items)')
  );
  for (const args of ['<u8>>', '<"u8">', '<u8, ,u16>', '<u8']) {
    assert.throws(() =>
      translator.toMeta(code(`convert::${args}(items)`), 'rattle')
    );
  }
});

it('keeps module docs separate from free function docs and ordinary comments portable', () => {
  const prefix = '// License\n//! File docs\n/// Identity\n';
  const tree = translator.toMeta(prefix + source, 'rattle');
  assert.equal(translator.fromMeta(tree, 'rattle'), prefix + expected);
  assert.equal(tree.rattle.leadingComments[1].text, '! File docs');
  assert.equal(tree.rattle.routines[0].leadingComments[0].text, '/ Identity');
  const plain = translator.toMeta('// License\nfn main() {}\n', 'rattle');
  assert.equal(plain.rattle, undefined);
  assert.match(translator.fromMeta(plain, 'rust'), /\/\/ License/u);
});

it('indexes array values returned by Rattle calls', () => {
  const input =
    '#![dialect(Rust)]\nfn table() -> [u8; 2] { [3, 7] }\nfn main() { let changed = &mut table(); changed[0] = 9; println!("{}", table()[1]); }\n';
  const output = translator.translate(input, 'rattle', 'rattle');
  assert.ok(output.includes('return [3, 7];'), output);
  assert.ok(output.includes('let changed = &mut table();'), output);
  assert.ok(output.includes('table()[1]'), output);
  assert.ok(output.includes('fn table() -> [u8; 2]'), output);
  assert.equal(translator.translate(output, 'rattle', 'rattle'), output);
});

it('keeps Rattle fixed arrays distinct from adjacent vector declarations', () => {
  const source =
    '#![dialect(Rust)]\nfn main() { let a = [1, 2]; let b = vec![3, 4]; println!("{} {}", a[0], b[0]); }';
  const output = translator.translate(source, 'rattle', 'rattle');
  assert.ok(output.includes('let a = [1, 2];'), output);
  assert.ok(output.includes('= vec![3, 4];'), output);
});

it('keeps boolean defaults and overrides on Rattle trait methods', () => {
  const input =
    'trait Flag { fn on(&self) -> bool { false } }\nstruct Yes;\nimpl Flag for Yes { fn on(&self) -> bool { true } }\n';
  const output = translator.translate(input, 'rattle', 'rattle');
  assert.match(output, /bool \{\s+false\s+\}[\s\S]+bool \{\s+true\s+\}/u);
  assert.equal(translator.translate(output, 'rattle', 'rattle'), output);
});

it('keeps Rattle integer widths and exact values without a dialect attribute', () => {
  const input =
    'fn main() -> u8 { let a = &1u32; let b = 0xffff_ffff_ffff_ffffu64; let c = 12_157_665_459_056_928_801u64; 0xffu8 }';
  const output = translator.translate(input, 'rattle', 'rattle');
  for (const part of [
    '&1u32',
    '12157665459056928801u64',
    '18446744073709551615u64',
    'return 255u8;',
  ]) {
    assert.ok(output.includes(part), output);
  }
  assert.equal(translator.translate(output, 'rattle', 'rattle'), output);
});

it('distinguishes Rattle lifetimes from type names and tuple elements', () => {
  const code = `struct Window<'a, 'b: 'a, T: Copy + 'b>(&'a mut (T, &'b T), (T,), ());
impl<'a, T: Copy + 'a> Window<'a, 'a, T> {
}
`;
  const tree = translator.toMeta(code, 'rattle');
  const [window] = tree.rattle.structures;
  assert.equal(window.parameters[1].bounds[0].kind, 'RattleLifetime');
  const reference = window.fields[0].fieldType;
  assert.equal(reference.lifetime.name, 'a');
  assert.equal(reference.element.elements[1].lifetime.name, 'b');
  assert.equal(translator.fromMeta(tree, 'rattle'), code);
  assert.throws(
    () => translator.toMeta("struct A<'b, 'b>(&'b (u8,));", 'rattle'),
    /duplicate type parameter/u
  );
});

it('preserves free function lifetimes and coercions to mutable slices', () => {
  const input = `fn nothing<'a, T>() -> &'a [T] { &[] }
fn take<'a>(slice: &mut &'a mut [u8]) -> &'a mut [u8] { std::mem::replace(slice, &mut []) }
fn main() { let mut bytes = [1, 2]; let mut slice: &mut [u8] = &mut bytes; let length = take(&mut slice).len(); let other = nothing::<u8>().len(); }
`;
  const output = translator.translate(input, 'rattle', 'rattle');
  for (const text of [
    "&mut &'a mut [u8]",
    ': &mut [u8] = &mut bytes;',
    'nothing::<u8>()',
  ]) {
    assert.ok(output.includes(text), output);
  }
  assert.equal(translator.translate(output, 'rattle', 'rattle'), output);
});

it('keeps unit variants, associated constants and text in methods', () => {
  const code = String.raw`impl Example {
    fn next(&self) -> Option<u8> {
        None
    }
    fn limit(&self) -> u8 {
        u8::MAX
    }
    fn show(&self) {
        print!("{} \"ok\"\n", self.0);
    }
}
`;
  assert.equal(translator.translate(code, 'rattle', 'rattle'), code);
  assert.throws(
    () => translator.toMeta(code.replace('u8::MAX', 'u8::'), 'rattle'),
    /expected identifier/u
  );
});

it('Rattle tuple fields bind before dereference and casts in standalone routines', () => {
  const input =
    'fn get(shelf: &Shelf) -> u8 { *shelf.0.1 as u8 }\nfn other(shelf: &Shelf) -> u8 { (*shelf).0 }';
  const output = translator.translate(input, 'rattle', 'rattle');
  assert.ok(output.includes('(*shelf.0.1 as u8)'), output);
  assert.ok(output.includes('(*shelf).0'), output);
  assert.equal(translator.translate(output, 'rattle', 'rattle'), output);
  for (const field of ['00', '0_1', '0u8', '0x10']) {
    assert.throws(() =>
      translator.toMeta(input.replace('shelf.0.1', `shelf.${field}`), 'rattle')
    );
  }
});

it('keeps dereferenced receiver writes and fixed arrays in associated methods', () => {
  const code = `impl Counter {
    fn increment(&mut self) {
        *self.count += 1;
    }
    fn pair(&self) -> Pair {
        Pair([*self.count, 0])
    }
}
`;
  const tree = translator.toMeta(code, 'rattle');
  const [increment, pair] = tree.rattle.structures[0].members;
  assert.equal(increment.updates[0].target.kind, 'RattleDeref');
  assert.equal(pair.body.arguments[0].kind, 'ArrayLiteral');
  assert.equal(translator.fromMeta(tree, 'rattle'), code);
  for (const invalid of [
    code.replace('&mut self', '&self'),
    code.replace('*self.count +=', '*self.get() +='),
  ]) {
    assert.throws(
      () => translator.toMeta(invalid, 'rattle'),
      /mutable receiver/u
    );
  }
});

it('retains computed receivers of Rattle subscripts', () => {
  for (const receiver of ['make(x).0', 'make::<u8>(x)', 'x.read(&y)']) {
    const code = `#![dialect(Rust)]
fn item(x: u8, y: u8) -> u8 {
    return ${receiver}[0];
}
`;
    assert.equal(translator.translate(code, 'rattle', 'rattle'), code);
  }
});

it('keeps callable arguments, return types and object bounds in native signatures', () => {
  const code = `pub struct Handler(Box<dyn FnMut(&mut u8) + Send + 'static>);
pub trait Work: FnOnce() {
    fn run(&self, test: fn(u8, u8) -> bool) -> impl Fn() -> u8;
}
pub fn apply<T, F: FnOnce(T) -> T + Send>(call: F, value: T) -> T {
    return call(value);
}
`;
  const tree = translator.toMeta(code, 'rattle');
  const callable =
    tree.rattle.routines[0].typeParameters[1].bounds[0].traitType;
  assert.equal(callable.kind, 'RattleCallableType');
  assert.equal(callable.arguments[0].name, 'T');
  assert.equal(callable.result.name, 'T');
  assert.equal(translator.fromMeta(tree, 'rattle'), code);
  for (const bad of ['Fn(,)', 'Fn(u8 u8)', 'Fn() ->', 'fn()']) {
    assert.throws(() =>
      translator.toMeta(code.replace('FnOnce()', bad), 'rattle')
    );
  }
});

it('preserves conditional values and precedence in Rattle method bodies', () => {
  const code = `trait Shape {
    fn count(&self, copies: u8) -> u8 {
        if self.round() || copies == 0 { 0 } else { self.sides() + count(self, copies - 1) }
    }
    fn mask(&self, n: u8) -> u8 {
        (n + 1) * (n - (n - 2)) & *self.bits >> 1
    }
}
`;
  const tree = translator.toMeta(code, 'rattle');
  const [count, mask] = tree.rattle.structures[0].members;
  assert.equal(count.body.kind, 'RattleChoice');
  assert.equal(count.body.test.operator, 'or');
  assert.equal(count.body.otherwise.operator, 'add');
  assert.equal(mask.body.operator, 'bitAnd');
  assert.equal(mask.body.right.left.kind, 'RattleDeref');
  assert.equal(translator.fromMeta(tree, 'rattle'), code);
  for (const bad of ['copies = = 0', 'copies == 0 == 1', 'copies +']) {
    assert.throws(() =>
      translator.toMeta(code.replace('copies == 0', bad), 'rattle')
    );
  }
});

it('retains tuple values and simultaneous Rattle bindings', () => {
  const code = `#![dialect(Rust)]
fn reorder(x: u8, y: u8) -> u8 {
    let (mut x, _, y) = (y, (x,), x);
    let (z,) = (x,);
    x = y;
    return z;
}
`;
  const tree = translator.toMeta(code, 'rattle');
  const first = tree.functions[0].body.statements[0];
  assert.equal(first.kind, 'RattleTupleBinding');
  assert.equal(first.bindings[0].mutable, true);
  assert.equal(first.bindings[1].name, '_');
  assert.equal(first.value.elements[1].kind, 'RattleTuple');
  assert.equal(translator.fromMeta(tree, 'rattle'), code);
  assert.throws(() =>
    translator.toMeta(code.replace('(z,)', '(z,,)'), 'rattle')
  );
  assert.throws(() =>
    translator.toMeta(code.replace('y, (x,)', 'y, ,'), 'rattle')
  );
});

it('retains projected defaults and nested associated type bounds', () => {
  const code = `pub struct Peek<S: Source, T = <S as Source>::Item>(S, T);
trait Nested: Source<Item: Source<Item: Clone + Weigh>> {
}
`;
  const tree = translator.toMeta(code, 'rattle');
  const projected = tree.rattle.structures[0].parameters[1].defaultType;
  assert.equal(projected.kind, 'RattleProjectedType');
  assert.equal(projected.receiver.name, 'S');
  assert.equal(translator.fromMeta(tree, 'rattle'), code);
  projected.name = 'Output';
  assert.equal(
    translator.fromMeta(tree, 'rattle'),
    code.replace('::Item', '::Output')
  );
  for (const bad of [
    '<S Source>::Item',
    '<S as Source>Item',
    '<S as [u8]>::Item',
  ]) {
    assert.throws(() =>
      translator.toMeta(code.replace('<S as Source>::Item', bad), 'rattle')
    );
  }
});

it('preserves editable where predicates before proof clauses and on associated members', () => {
  const code = `fn repeated<S: Scale>(x: u8) -> u8
where
    S::Item: Weigh,
    <S as Scale>::Item: Clone + Copy,
    ensures { result ≡ x }
{
    x
}`;
  const tree = translator.toMeta(code, 'rattle');
  const { predicates, conditions } = tree.rattle.routines[0];
  assert.equal(predicates[0].subject.name, 'S::Item');
  assert.equal(predicates[1].subject.kind, 'RattleProjectedType');
  assert.equal(conditions[0].keyword, 'ensures');
  predicates[1].bounds[1].traitType.name = 'Debug';
  const out = translator.fromMeta(tree, 'rattle');
  assert.match(out, /Clone \+ Debug,/u);
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
  const items = `trait Rows {
    type Row<'a>: Clone
    where
        Self: 'a;
    fn head<'a>(&self, other: &'a u8) -> &'a u8
    where
        Self: 'a;
}
impl<I> Shipped for Parcel<I>
where
    Self: Weighed,
    I: Iterator,
{
}
struct Bound<T>(T)
where
    T: Copy;
`;
  assert.equal(translator.translate(items, 'rattle', 'rattle'), items);
  for (const bad of ['where', 'where T', 'where T:', 'where T: A,,']) {
    assert.throws(() =>
      translator.toMeta(`fn f<T>(x: u8) -> u8 ${bad} { x }`, 'rattle')
    );
  }
});

it('retains floating widths and parenthesizes negative Rattle method receivers', () => {
  const code = `fn check() -> bool {
    let first = (-0.5f32).floor();
    let second = 2_f64.powi(-2);
    let third = (-128i8).checked_sub(1).is_none();
    first == -1.0f32 && second == 25e-2f64 && third
}`;
  const out = translator.translate(code, 'rattle', 'rattle');
  for (const part of [
    '(-0.5f32).floor()',
    '2.0f64.powi(-2)',
    '(-128i8).checked_sub(1)',
    'first == -1.0f32',
    'second == 0.25f64',
  ]) {
    assert.ok(out.includes(part), out);
  }
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('distinguishes tuples, unary operands and callable fields in Rattle methods', () => {
  const code = `impl Runner {
    fn pair(&self) -> (i32, (bool,)) {
        (-self.0, (!(self.1 && self.2),))
    }
    fn run(&self) { (self.3)(()); (self.4)() }
    fn one(&self) -> () { () }
}`;
  const out = translator.translate(code, 'rattle', 'rattle');
  for (const part of [
    '(-self.0, (!(self.1 && self.2),))',
    '(self.3)(());',
    '(self.4)()',
  ]) {
    assert.ok(out.includes(part), out);
  }
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('returns an owned string for format! even with a single borrowed argument', () => {
  const code =
    'fn describe<T: ?Sized>(value: &T) -> String { format!("{:?}", value) }';
  const out = translator.translate(code, 'rattle', 'rattle');
  assert.ok(out.includes('-> String'), out);
  assert.ok(out.includes('return format!("{:?}", value);'), out);
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('keeps nested move closures and typed writes in Rattle', () => {
  const code = `fn work(data: &mut [u8]) {
    thread::scope(|scope| {
        data.iter_mut().for_each(|value| {
            scope.spawn(move || change(value));
        });
    });
    apply(&|x: &mut u8| *x *= 2);
    set(|i: usize, value: u8| data[i] = value);
    check(|mut n: u8| -> u8 { n += 1; n });
}`;
  const out = translator.translate(code, 'rattle', 'rattle');
  for (const part of [
    'thread::scope(|scope| {',
    'scope.spawn(move || change(value));',
    '|x: &mut u8| *x *= 2',
    '|i: usize, value: u8| data[i] = value',
    '|mut n: u8| -> u8 {',
    'return n;',
  ]) {
    assert.ok(out.includes(part), out);
  }
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('preserves Rattle range bounds, iterator bindings and explicit clones', () => {
  const code = `#![dialect(Rust)]
fn visit(items: &[u8], end: u8) {
    for _ in 0..end {
        let items = items.clone();
        for item in items { consume(*item); }
    }
    for mut i in 0..=255u8 { consume(i); }
    for (index, item) in items.iter().enumerate() { send(index, *item); }
    for &value in items { consume(value); }
}`;
  const out = translator.fromMeta(translator.toMeta(code, 'rattle'), 'rattle');
  assert.equal(translator.translate(code, 'rattle', 'rattle'), out);
  for (const part of [
    'for _ in 0..end {',
    'let items = items.clone();',
    'for item in items {',
    'for mut i in 0..=255u8 {',
    'for (index, item) in items.iter().enumerate() {',
    'for &value in items {',
  ]) {
    assert.ok(out.includes(part), out);
  }
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});
