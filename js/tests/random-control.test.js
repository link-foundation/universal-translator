import { throws } from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'test-anywhere';
import task from '../../examples/rosetta/2206.json' with { type: 'json' };
import { createTranslator } from '../src/index.js';
import { meaningDifference } from '../src/meta/tree.js';

const translator = createTranslator();
const read = (source, target) => translator.toMeta(source, target);
const assertRoundTrip = (meta, target) => {
  const generated = translator.fromMeta(meta, target, { from: 'javascript' });
  expect(meaningDifference(meta, read(generated, target))).toBe(undefined);
  return generated;
};

it('preserves one draw beside simple arithmetic, array indices and comparisons', () => {
  const draw = 'Math.floor(Math.random() * 2)';
  const assignments = `const bits = [0];
bits[0] = ${draw};
const head = 1 + ${draw};
const tail = head * 2 + ${draw};`;
  const source = `${assignments}
if (${draw} === 1) { console.log(tail); }
`;
  for (const target of ['ada', 'pascal']) {
    assertRoundTrip(read(source, 'javascript'), target);
    for (const statement of [
      `const value = ${draw} + ${draw};`,
      `if (false && ${draw} === 1) { console.log(0); }`,
      `const bits = [0, 0]; bits[${draw}] = ${draw};`,
      `function next() { return ${draw}; } const value = next() + ${draw};`,
    ]) {
      throws(
        () =>
          translator.fromMeta(read(statement, 'javascript'), target, {
            from: 'javascript',
          }),
        /complete value/u
      );
    }
  }
  assertRoundTrip(read(assignments, 'javascript'), 'fortran');
  throws(
    () =>
      translator.fromMeta(
        read(`const x = 0 * ${draw};`, 'javascript'),
        'fortran',
        { from: 'javascript' }
      ),
    /complete value/u
  );
});

describe('bounded random draws with loop exits', () => {
  for (const [target, sample] of [
    ['rocq', 'chosen'],
    ['sql', 'candidate'],
  ]) {
    it(`lifts the independent ${target} program and writes back its effects`, () => {
      const meta = read(task.source, 'javascript');
      let independentSource = task.source.replaceAll('first', sample);
      if (target === 'rocq') {
        independentSource = independentSource.replace(
          'console.log(Math.floor(Math.random() * 20));',
          'const other = Math.floor(Math.random() * 20); console.log(other);'
        );
      }
      const independent = read(independentSource, 'javascript');
      expect(
        meaningDifference(independent, read(task.sources[target], target))
      ).toBe(undefined);
      assertRoundTrip(meta, target);
    });
  }

  it('keeps ordered SQL draws and quotes scalar keywords used as identifiers', () => {
    const source = task.source.replaceAll('first', 'current_time');
    const sql = assertRoundTrip(read(source, 'javascript'), 'sql');
    expect(sql).toContain('"current_time"');
    expect(sql).toContain('ORDER BY');
    throws(
      () => read(sql.replaceAll('"current_time"', 'current_time'), 'sql'),
      /inconsistent bounded draw loop column/u
    );
    throws(() => read(`${sql}SELECT 42;`, 'sql'), /only query/u);
  });

  it('rejects SQLite queries with mismatched limits, rows or exit conditions', () => {
    const sql = task.sources.sql;
    for (const [before, after, error] of [
      ['ELSE 20', 'ELSE 19', 'invalid bounded draw loop literal first'],
      ['THEN 20', 'THEN 20.0', 'invalid bounded draw loop limit second'],
      [
        'ORDER BY step',
        'ORDER BY candidate',
        'inconsistent bounded draw loop column ordinal',
      ],
      ['<> 10', '<> 20', 'must have a reachable exit'],
      [
        'WHERE phase = 1',
        'WHERE phase = 0',
        'expected 1 in the bounded draw loop',
      ],
    ]) {
      expect(sql).toContain(before);
      throws(
        () => read(sql.replace(before, after), 'sql'),
        (thrown) => thrown.message.includes(error)
      );
    }
    const illegal = task.source.replace('first === 10', 'first === 20');
    throws(
      () =>
        translator.fromMeta(read(illegal, 'javascript'), 'sql', {
          from: 'javascript',
        }),
      /non-query-program/u
    );
  });

  it('keeps Rocq loop conditions and guarded operands effectful', () => {
    const source = `function draw() { return Math.floor(Math.random() * 20); }
let copies = 0;
while (draw() === 9) {
  copies = copies + 1;
}
if (copies > 0 && draw() === 10) {
  console.log(100);
}
if (copies > 0 || draw() === 10) {
  console.log(copies);
}
const values = new Array(draw()).fill(draw());
console.log(values.length);
`;
    const rocq = assertRoundTrip(read(source, 'javascript'), 'rocq');
    expect(rocq).toContain('HostIO.loop_while_io');
    expect(rocq).toContain('HostIO.and_values');
    expect(rocq).toContain('HostIO.or_values');
  });

  it('threads Rocq mutable state before exits and propagates nested returns', () => {
    const source = `function stopAt(limit) {
  let total = 0;
  let rounds = 0;
  while (total < 4) {
    total = total + 1;
    while (true) {
      rounds = rounds + 1;
      if (total === limit) { return rounds + total; }
      break;
    }
    if (total === 3) { break; }
  }
  return rounds * 10 + total;
}
console.log(stopAt(2));
`;
    const rocq = assertRoundTrip(read(source, 'javascript'), 'rocq');
    expect(rocq).toContain('HostIO.break_loop (total, rounds)');
    expect(rocq).toContain('HostIO.return_from_loop (HostIO.return_from_loop');
  });

  it('rejects Rocq draw bindings that are discarded, repeated or reordered', () => {
    const draw = (name, bound = 20) =>
      `${name} <- HostIO.random_below ${bound} ;;`;
    const first = 'ut_io_value_1';
    const second = 'ut_io_value_2';
    const program = (body) => `Load rocq_runtime.
Load common_library_io.
Definition main (_ : unit) : Action unit unit := (
  ${body}
  pure tt).
Extraction "extracted.ml" main.
`;
    for (const body of [
      `${draw(first)} print_line (show 17) ;;`,
      `${draw(first)} print_line (show (${first} + ${first})) ;;`,
      `${draw(first)} ${draw(second)} print_line (show (${second} - ${first})) ;;`,
      `${draw(first)} (if true then print_line (show ${first}) ;; pure tt else pure tt) ;;`,
      `${draw(first, 0)} print_line (show ${first}) ;;`,
    ]) {
      throws(() => read(program(body), 'rocq'), /Rocq bounded draw/u);
    }
    const noLibrary = program(
      `${draw(first)} print_line (show ${first}) ;;`
    ).replace('Load common_library_io.', '');
    throws(() => read(noLibrary, 'rocq'), /require Load common_library_io/u);
    const badState = task.sources.rocq.replace(
      'HostIO.break_loop tt',
      'HostIO.break_loop chosen'
    );
    expect(() => read(badState, 'rocq')).toThrow();
    throws(
      () => read(program('stop (HostIO.break_loop tt) ;;'), 'rocq'),
      /requires an enclosing breakable loop/u
    );
  });
});

it('keeps LLVM and Fortran draws next to their single arithmetic or array assignment', () => {
  for (const id of [6102, 6114, 7373, 8935, 9651, 10323]) {
    const path = new URL(`../../examples/rosetta/${id}.json`, import.meta.url);
    const { source, sources } = JSON.parse(readFileSync(path, 'utf8'));
    for (const [from, input] of [
      ['javascript', source],
      ['rust', sources.rust],
    ]) {
      const fortran = translator.translate(input, from, 'fortran');
      expect(
        meaningDifference(read(input, from), read(fortran, 'fortran'))
      ).toBe(undefined);
      const llvm = translator.translate(input, from, 'llvm');
      expect(meaningDifference(read(input, from), read(llvm, 'llvm'))).toBe(
        undefined
      );
      if (id === 6102 && from === 'javascript') {
        const store = llvm
          .split('\n')
          .find(
            (line) =>
              line.includes('store i64') && line.endsWith('ptr %secret.addr')
          );
        expect(typeof store).toBe('string');
        for (const replacement of [
          `${store}\n${store}`,
          `  store i64 0, ptr %secret.addr\n${store}`,
        ]) {
          throws(
            () => read(llvm.replace(store, replacement), 'llvm'),
            /immediate consumer/u
          );
        }
      }
    }
  }
});

it('requires a branch to consume the draw once and rejects constant Fortran comparisons', () => {
  const draw = 'Math.floor(Math.random() * 2)';
  const source = `if (${draw} === 1) { console.log(1); }`;
  assertRoundTrip(read(source, 'javascript'), 'fortran');
  for (const comparison of [
    `${draw} === 2`,
    `false && ${draw} === 1`,
    `${draw} !== ${draw}`,
  ]) {
    throws(
      () =>
        translator.translate(
          `if (${comparison}) { console.log(1); }`,
          'javascript',
          'fortran'
        ),
      /complete value/u
    );
  }
  const llvm = translator.translate(source, 'javascript', 'llvm');
  const branch = llvm.split('\n').find((line) => line.includes('br i1 '));
  expect(typeof branch).toBe('string');
  // Back-to-back terminators fail layout validation before use counting.
  throws(
    () => read(llvm.replace(branch, `${branch}\n${branch}`), 'llvm'),
    /neither branch target/u
  );
  const fallthrough = branch.split('label %').at(-1);
  const repeated = branch.replace(`%${fallthrough}`, '%repeated');
  for (const changed of [
    llvm.replace(branch, `  call i64 @ut_host_random_below(i64 2)\n${branch}`),
    llvm.replace(`${fallthrough}:`, `${fallthrough}:\n${repeated}\nrepeated:`),
  ]) {
    throws(() => read(changed, 'llvm'), /immediate consumer/u);
  }
});
