import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { it } from 'test-anywhere';
import { checkEquivalence, createTranslator } from '../src/index.js';

const translator = createTranslator();

function sourceFor(id) {
  return JSON.parse(
    readFileSync(
      new URL(`../../examples/rosetta/${id}.json`, import.meta.url),
      'utf8'
    )
  ).source;
}

for (const id of [
  117, 377, 401, 402, 424, 1304, 1454, 1952, 2051, 6120, 6124, 6183, 6436, 6730,
  6821, 6990, 7241, 7293, 9670, 9740, 9861, 10038, 10065, 10271, 10558, 10608,
  11633, 11753, 11937, 12579, 12606, 12615, 12617, 12639, 12643, 12980, 12990,
  13563, 13607, 13614, 13641, 13823, 14162, 14298, 14323, 20278, 20283, 21333,
  21357, 21361,
]) {
  it(`preserves closed Unicode inputs in SQLite for Rosetta ${id}`, () => {
    const source = sourceFor(id);
    const rust = translator.translate(source, 'javascript', 'rust');
    for (const [from, input] of [
      ['javascript', source],
      ['rust', rust],
    ]) {
      const checked = checkEquivalence(translator, {
        source: input,
        from,
        to: 'sql',
      });
      assert.ok(checked.equivalent);
      assert.match(checked.translation, /json_extract\(v_utinput0,/u);
      assert.match(checked.translation, /ORDER BY ut_tick/u);
    }
  });
}

it('snapshots clamped bounds only for slices of one immutable input', () => {
  const source = sourceFor(377);
  const checked = checkEquivalence(translator, {
    source: source.replace('(text, start, i)', '(text, start - 1, i + 1)'),
    from: 'javascript',
    to: 'sql',
  });
  assert.ok(checked.equivalent);
  assert.match(checked.translation, /v_utslicestarts/u);
  for (const input of [
    source.replace('count++;', 'words[count] = "other"; count++;'),
    source.replace('count++;', 'text = ""; count++;'),
    source.replace('(text, start, i)', '("other", start, i)'),
    source.replace('fill("")', 'fill("other")'),
  ]) {
    assert.notEqual(input, source);
    assert.throws(() => translator.translate(input, 'javascript', 'sql'));
  }
});

it('requires a pure first-match helper and full pairs for SQLite lookup', () => {
  const source = sourceFor(14298);
  for (const input of [
    source.replace('i < 52', 'i < 51'),
    source.replace('return i;', 'return i + 1;'),
    source.replace('2 * j + 2', '2 * j + 1'),
    source.replace('j < 9', 'j < 10'),
    source
      .replace('const key =', 'let key =')
      .replace('j++) {', 'j++) { key = "th";'),
  ]) {
    assert.throws(
      () => translator.translate(input, 'javascript', 'sql'),
      /non-query-program/u
    );
  }
});

it('compares a filtered prefix to a literal before the next append', () => {
  const { sources } = JSON.parse(
    readFileSync(
      new URL('../../examples/rosetta/9399.json', import.meta.url),
      'utf8'
    )
  );
  const checked = checkEquivalence(translator, {
    source: sources.python,
    from: 'python',
    to: 'sql',
  });
  assert.ok(checked.equivalent);
  assert.match(checked.translation, /v_utinputcmp/u);
});

it('rejects mutable views of a scalar slice', () => {
  const input = sourceFor(13563)
    .replace('const word =', 'let word =')
    .replace('let previous =', 'word = ""; let previous =');
  assert.throws(
    () => translator.translate(input, 'javascript', 'sql'),
    /non-query-program/u
  );
});

it('requires a stable word count and distinguishes presence from measured length', () => {
  const source = sourceFor(12990);
  for (const input of [
    source.replace('words.length;', 'words.length + 1;'),
    source.replace(
      'const count = words.length;',
      'let count = words.length; count++;'
    ),
    source.replace('if (out !== "")', 'if (ut_scalar_length(out) > 1)'),
  ]) {
    assert.throws(
      () => translator.translate(input, 'javascript', 'sql'),
      /non-query-program/u
    );
  }
});

it('rejects unproven second passes and non-scalar writes to a selection', () => {
  const source = sourceFor(13607);
  for (const input of [
    source.replace('words[j]', 'words[j + 1]'),
    source.replace('j < words', 'j <= words'),
    source.replace('next = c;', 'next = "ab";'),
    source.replace('previous = next;', 'previous = output;'),
  ]) {
    assert.throws(
      () => translator.translate(input, 'javascript', 'sql'),
      /non-query-program/u
    );
  }
});

it('rejects unbounded or shifted word scans', () => {
  const source = sourceFor(6730);
  for (const input of [
    source.replace('separators[j]', 'separators[j + 1]'),
    source.replace('j < separators', 'j <= separators'),
    source.replace('let j = 0', 'let j = -1'),
    source.replace('j++;', 'j = 0; j++;'),
  ]) {
    assert.throws(
      () => translator.translate(input, 'javascript', 'sql'),
      /non-query-program/u
    );
  }
});

it('keeps paired reads within their own word list', () => {
  const source = sourceFor(11753);
  for (const input of [
    source.replace('words[j]', 'words[j + 1]'),
    source.replace('j < i', 'j <= i + 1'),
    source.replace('const b = words[j];', 'let b = words[j]; b = a;'),
  ]) {
    assert.throws(
      () => translator.translate(input, 'javascript', 'sql'),
      /non-query-program/u
    );
  }
});

it('retains word-list comments and rejects reads of a different element', () => {
  const source = sourceFor(10271);
  const compile = (input) => translator.translate(input, 'javascript', 'sql');
  assert.match(compile(source), /Dotted extensions are supported\./u);
  assert.throws(
    () =>
      compile(
        source.replace(
          'ut_scalar_length(exts[i])',
          'ut_scalar_length(exts[i + 1])'
        )
      ),
    /non-query-program/u
  );
});

it('requires guards and single-scalar appends for indexed text buffers', () => {
  const source = sourceFor(1952);
  for (const changed of [
    source.replace('best < 0 || ', ''),
    source.replace('letters += c;', 'letters += "ab";'),
    source.replace('let letters = "";', 'let letters = "z";'),
  ]) {
    assert.throws(
      () => translator.translate(changed, 'javascript', 'sql'),
      /non-query-program/u
    );
  }
});

it('rejects generated-name collisions and out-of-bounds reads across input rows', () => {
  const source = sourceFor(6990);
  const compile = (input) => translator.translate(input, 'javascript', 'sql');
  assert.throws(
    () => compile(source.replaceAll('previous', 'utinputrow')),
    /non-query-program/u
  );
  assert.throws(
    () =>
      compile(
        source.replace('ut_scalar_at(text, i)', 'ut_scalar_at(text, i + 2)')
      ),
    /non-query-program/u
  );
});

it('detects a changed input in an emitted SQL argument vector', () => {
  const source = sourceFor(9740);
  const translation = translator
    .translate(source, 'javascript', 'sql')
    .replace('Hello', 'Hallo');
  assert.equal(
    checkEquivalence(translator, {
      source,
      from: 'javascript',
      to: 'sql',
      translation,
    }).equivalent,
    false
  );
});

it('does not narrow multi-character arguments to single scalar ranks', () => {
  const source = sourceFor(9670).replace('"a", "z"', '"aa", "z"');
  // The scalar-rank optimization cannot encode "aa". The literal-call
  // planner can compare the whole string, which excludes "a" in row one.
  const input = { source, from: 'javascript', to: 'sql' };
  const result = checkEquivalence(translator, input);
  assert.ok(result.equivalent, JSON.stringify(result.differences));
  const narrowed = result.translation.replace("'aa', 'z'", "'a', 'z'");
  assert.notEqual(narrowed, result.translation);
  assert.equal(
    checkEquivalence(translator, { ...input, translation: narrowed })
      .equivalent,
    false
  );
});

it('requires predicate calls to print one for true and zero for false', () => {
  const changed = sourceFor(117).replace('console.log(1)', 'console.log(0)');
  assert.throws(() => translator.translate(changed, 'javascript', 'sql'));
});

it('rejects tampering with zero-length vector initialization', () => {
  const source = sourceFor(14162);
  const sql = translator.translate(source, 'javascript', 'sql');
  assert.match(sql, /rtrim\(replace/u);
  assert.throws(() =>
    translator.toMeta(sql.replace('rtrim(', 'ltrim('), 'sql')
  );
});

it('preserves computed empty lengths without admitting negative sizes', () => {
  const source =
    'const count = 2; const data = new Array(count - 2).fill(7); console.log(data.length);';
  const result = checkEquivalence(translator, {
    source,
    from: 'javascript',
    to: 'sql',
  });
  assert.ok(result.equivalent);
  const current =
    "printf('[%s]', rtrim(replace(hex(zeroblob((v_count - 2))), '00', printf('%d,', 7)), ','))";
  const previous =
    "printf('[%s%d]', replace(hex(zeroblob((v_count - 2) - 1)), '00', printf('%d,', 7)), 7)";
  assert.ok(result.translation.includes(current));
  assert.throws(() =>
    translator.toMeta(result.translation.replace(current, previous), 'sql')
  );
  assert.throws(() =>
    translator.translate(source.replace('= 2', '= 1'), 'javascript', 'sql')
  );
});

it('reads old filled vectors only when every allocation is nonempty', () => {
  const source =
    'const count = 3; const data = new Array(count).fill(7); console.log(data.length);';
  const current =
    "printf('[%s]', rtrim(replace(hex(zeroblob(v_count)), '00', printf('%d,', 7)), ','))";
  const previous =
    "printf('[%s%d]', replace(hex(zeroblob(v_count - 1)), '00', printf('%d,', 7)), 7)";
  const legacy = (input) =>
    translator.translate(input, 'javascript', 'sql').replace(current, previous);
  const translation = legacy(source);
  assert.ok(translation.includes(previous));
  assert.throws(() =>
    translator.toMeta(
      translation.replace("printf('%d,', 7)", "printf('%d,', 8)"),
      'sql'
    )
  );
  assert.ok(
    checkEquivalence(translator, {
      source,
      from: 'javascript',
      to: 'sql',
      translation,
    }).equivalent
  );
  assert.throws(() =>
    translator.toMeta(legacy(source.replace('= 3', '= 0')), 'sql')
  );
});

it('rejects multi-scalar writes to a copy of a scalar', () => {
  const changed = sourceFor(401).replace('flip = hi;', 'flip = hi + lo;');
  assert.throws(
    () => translator.translate(changed, 'javascript', 'sql'),
    /non-query-program/u
  );
});

it('keeps SQLite text helpers private and rejects conditional exits', () => {
  const source = sourceFor(12579);
  const formatter = sourceFor(12639);
  for (const changed of [
    formatter.replaceAll('line', 'utleaf0xplace'),
    formatter.replace(
      'place *= 10;',
      'if (value === 10) return ""; place *= 10;'
    ),
    source.replaceAll('delta', 'utleaf0xyear'),
    source.replace('let day = 0;', 'if (year === 0) return 1; let day = 0;'),
    source.replace('let day = 0;', 'console.log(year); let day = 0;'),
  ]) {
    assert.throws(
      () => translator.translate(changed, 'javascript', 'sql'),
      /non-query-program/u
    );
  }
});

it('compares literal word keys against a constant text table inside a loop', () => {
  const source = sourceFor(18523);
  const rust = translator.translate(source, 'javascript', 'rust');
  for (const [from, input] of [
    ['javascript', source],
    ['rust', rust],
  ]) {
    const checked = checkEquivalence(translator, {
      source: input,
      from,
      to: 'sql',
    });
    assert.ok(checked.equivalent);
    assert.match(checked.translation, /json_extract\(v_utarrayscalars,/u);
    assert.match(checked.translation, /ORDER BY ut_tick/u);
  }
  // Ordinal ranks of dictionary entries do not order strings.
  const ordered = source.replace('names[i] === query', 'names[i] < query');
  assert.throws(() => translator.translate(ordered, 'javascript', 'sql'));
});

it('reads a header and prints exactly one line per descending SQLite iteration', () => {
  const task = JSON.parse(
    readFileSync(
      new URL('../../examples/rosetta/9863.json', import.meta.url),
      'utf8'
    )
  );
  for (const [from, source] of Object.entries({
    javascript: task.source,
    ...task.sources,
  })) {
    const result = checkEquivalence(translator, { source, from, to: 'sql' });
    assert.ok(result.equivalent, from);
    assert.equal(result.translation.match(/ut_read_line\(\)/gu).length, 2);
  }
  for (const changed of [
    task.source.replace('remaining--;', 'remaining++;'),
    task.source.replace('remaining--;', 'remaining = 2; remaining--;'),
    task.source.replace(
      'console.log(text);',
      'console.log(text); console.log(text);'
    ),
  ]) {
    assert.throws(
      () => translator.translate(changed, 'javascript', 'sql'),
      /non-query-program/u
    );
  }
});

it('validates a fixed word selection before scanning the rest of each row', () => {
  const chosen = sourceFor(21333);
  const first = sourceFor(10558);
  const direct = sourceFor(11633);
  for (const [source, before, after] of [
    [chosen, '["xxyyzzz"], 0', '["xxyyzzz"], 1'],
    [chosen, 'let total = 0;', 'index++; let total = 0;'],
    [first, 'words.length === 0', 'words.length === 1'],
    [first, 'const n =', 'words[0] = ""; const n ='],
    [direct, 'j++;', 'j += 2;'],
    [direct, 'j < words.length', 'j <= words.length'],
  ]) {
    const changed = source.replace(before, after);
    assert.notEqual(changed, source);
    assert.throws(() => translator.translate(changed, 'javascript', 'sql'));
  }
});

it('checks stored dictionary indices and rejects mutable entries', () => {
  const source = sourceFor(2051);
  for (const [before, after] of [
    ['months[month - 1]', 'months[month + 12]'],
    ['months[month - 1]', 'months[month - 2]'],
    ['let edge = 0;', 'months[0] = "other"; let edge = 0;'],
  ]) {
    const changed = source.replace(before, after);
    assert.notEqual(changed, source);
    assert.throws(() => translator.translate(changed, 'javascript', 'sql'));
  }
});
