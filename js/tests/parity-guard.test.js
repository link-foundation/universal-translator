import assert from 'node:assert/strict';
import { it } from 'test-anywhere';
import { checkParity } from '../../scripts/check-language-parity.mjs';

const demo = 'hello-world.js';
const base = {
  reference: {
    profiles: ['a', 'b'],
    programs: {
      [demo]: { language: 'javascript', refusals: { arrays: ['b'] } },
    },
  },
  portable: { print: 'console.log(2);' },
};
const paths = ['rust/src/formal/rules.rs'];

it('accepts complete new profiles, references and closed support gaps', () => {
  const next = globalThis.structuredClone(base);
  next.reference.profiles.push('c');
  next.reference.programs[demo].refusals = {};
  next.reference.programs.other = { language: 'javascript', refusals: {} };
  checkParity(base, next, paths);
  checkParity(base, base, ['docs/guide.md']);
});

it('requires distinct semantic coverage for a reader or writer change', () => {
  for (const path of [
    ...paths,
    'js/src/translator.js',
    'data/ontology/support.lino',
    'common-library/x.rb',
  ]) {
    const next = globalThis.structuredClone(base);
    assert.throws(() => checkParity(base, next, [path]), /distinct/u);
    next.portable.copy = 'console.log( 2 );';
    assert.throws(() => checkParity(base, next, [path]), /distinct/u);
    next.portable.other = 'console.log( 3 + 4 );';
    checkParity(base, next, [path]);
  }
});

it('rejects removed or weakened checks even with new tests', () => {
  const edits = [
    (next) => next.reference.profiles.pop(),
    (next) => delete next.reference.programs[demo],
    (next) => delete next.portable.print,
    (next) => {
      next.portable.print = 'console.log(0);';
    },
    (next) => next.reference.programs[demo].refusals.arrays.push('a'),
    (next) => {
      next.reference.profiles.push('c');
      next.reference.programs[demo].refusals.arrays.push('c');
    },
    (next) => {
      next.reference.programs.other = globalThis.structuredClone(
        base.reference.programs[demo]
      );
    },
  ];
  for (const edit of edits) {
    const next = globalThis.structuredClone(base);
    next.portable.other = 'console.log(1+2);';
    edit(next);
    assert.throws(() => checkParity(base, next, paths), assert.AssertionError);
  }
});

it('rejects replacing a reference to erase its last refusal', () => {
  const next = globalThis.structuredClone(base);
  next.reference.programs[demo].refusals = {};
  const changed = [...paths, `examples/programs/${demo}`];
  assert.throws(() => checkParity(base, next, changed), /reference source/u);
  next.portable.other = 'console.log(2 * 3);';
  assert.throws(() => checkParity(base, next, changed), /reference source/u);
});

it('rejects a renamed or reformatted copy across the two sets of programs', () => {
  const next = globalThis.structuredClone(base);
  next.portable.copy = '// existing reference\nconsole.log("Hello World!");';
  assert.throws(() => checkParity(base, next, paths), /distinct/u);

  const previous = globalThis.structuredClone(next);
  delete previous.reference.programs[demo];
  next.reference.programs[demo].refusals = {};
  assert.throws(() => checkParity(previous, next, paths), /distinct/u);

  next.reference.programs['ackermann-function.js'] = { language: 'javascript' };
  checkParity(previous, next, paths);
});
