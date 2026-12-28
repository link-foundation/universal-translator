import { expect, it } from 'test-anywhere';
import runtime from '../../data/runtime/runtime-operations.json' with { type: 'json' };
import { createTranslator } from '../src/index.js';
import { meaningDifference } from '../src/meta/tree.js';

// Native API references at the revisions pinned in keyword-sources.json
// Blood std/sys/stdio_tests.blood, std/text/utf8.blood and std/text/ops.blood
// Kova lib/std/utf8/utf8.kova and lib/std/radix/radix.kova
const translator = createTranslator();
const read = `import { readCharacter } from './common-library.mjs';

function next() { return readCharacter(); }
console.log(next());`;
const helper = (kind, name) =>
  `// Universal Translator integer radix operation: ${name}\n${runtime.javascript[kind].replaceAll('@NAME@', name)}`;
const radix = [
  helper('ParseIntegerRadix', 'ut_parse_integer_radix'),
  helper('FormatIntegerRadix', 'ut_format_integer_radix'),
  'console.log(ut_format_integer_radix(ut_parse_integer_radix("-0xff", 0), 19));',
  'console.log(ut_parse_integer_radix("1fffffffffffff", 16));',
].join('\n');

function roundTrip(source, language) {
  const original = translator.toMeta(source, 'javascript');
  const written = translator.fromMeta(original, language, {
    from: 'javascript',
  });
  expect(
    meaningDifference(original, translator.toMeta(written, language))
  ).toBe(undefined);
  return written;
}

it('reads Kova literal type hints in assignments without erasing conversions', () => {
  const source = 'let sign = 1; sign = 0 - 1; console.log(sign);';
  const code = roundTrip(source, 'kova').replace('0 - 1', 'i64(0) - 1');
  expect(code).toContain('sign = i64(0) - 1');
  const read = (value) =>
    translator.translate(code.replace('i64(0)', value), 'kova', 'javascript');
  expect(read('i64(0)')).toContain('sign = 0 - 1;');
  expect(read('i64(1.5)')).not.toContain('sign = 1.5 - 1;');
  expect(read('obj.i64(1)')).toContain('obj.i64(1)');
});

it('keeps Kova scalar offsets distinct from a position function and reads earlier helpers', () => {
  const source = [
    '// Universal Translator Unicode scalar operation: ut_scalar_at',
    runtime.javascript.TextItem.replaceAll('@NAME@', 'ut_scalar_at'),
    'function position(i) { return ut_scalar_at("abc", i); }',
    'console.log(position(1));',
  ].join('\n');
  const written = roundTrip(source, 'kova');
  expect(written).toContain('fn position(');
  expect(written).toContain(
    'for ut_scalar_position, scalar in utf8::code_points'
  );
  const legacy = written
    .replaceAll('ut_scalar_position', 'position')
    .replace('fn position(', 'fn lookup(')
    .replace('position(1)', 'lookup(1)');
  const expected = translator.toMeta(
    source.replaceAll('position(', 'lookup('),
    'javascript'
  );
  expect(meaningDifference(expected, translator.toMeta(legacy, 'kova'))).toBe(
    undefined
  );
});

for (const language of ['blood', 'kova']) {
  it(`propagates ${language} character input through a function call`, () => {
    const written = roundTrip(read, language);
    if (language === 'blood') {
      expect(written).toContain('std.text.scalar_len(buf.view_of()[0])');
      expect(written).toContain('return ut_read_character()?');
      expect(written).toContain(
        'pub fn main() fails { std.sys.IoError, std.Malformed }'
      );
    } else {
      expect(written).toContain('import std::fs');
      expect(written).toContain('return try ut_read_character(io)');
      expect(written).toContain('try next(io)');
    }
  });

  it(`preserves nested integer radix operations in ${language}`, () => {
    const written = roundTrip(radix, language);
    expect(written).toContain(
      'ut_format_integer_radix(ut_parse_integer_radix('
    );
    expect(written).toContain('9007199254740991');
    const changed = written.replace('9007199254740991', '42');
    expect(() => translator.toMeta(changed, language)).toThrow();
  });
}

for (const language of ['blood', 'kova']) {
  it(`keeps signed range indices and compound initializers in ${language}`, () => {
    const source =
      'let value = 0 - 1; for (let i = 0 - 2; i < 3; i++) { value += i; } console.log(value);';
    const written = roundTrip(source, language);
    expect(written).toContain('value: i64 = 0 - 1');
    expect(written).toContain(
      language === 'blood' ? '0 - 2..3i64' : '0 - 2..<i64(3)'
    );
  });
}

it('provides Blood with the element type of a populated vector', () => {
  const written = roundTrip(
    'let values = [2, 3]; console.log(values[1]);',
    'blood'
  );
  expect(written).toContain('values: Vec<i64> = [2, 3]');
});

for (const language of ['blood', 'kova']) {
  it(`copies borrowed values into owned results and local buffers in ${language}`, () => {
    const text = roundTrip(
      'function identity(line) { return line; } console.log(identity("hi"));',
      language
    );
    expect(text).toContain('return line.clone()');
    const copied = roundTrip(
      'function word() { return "hi"; } const original = word(); const saved = original; console.log(saved);',
      language
    );
    expect(copied).toContain('saved = original.clone()');
    const array = roundTrip(
      'function replace(items) { items[0] = 5; return items[0]; } console.log(replace([2]));',
      language
    );
    expect(array).toContain('= initial_items.clone()');
  });
  it(`types arithmetic inside ${language} output strings`, () => {
    const code = roundTrip(
      'console.log(0 - 190); console.log(140 + 99 - 110);',
      language
    );
    expect(code).toContain(language === 'blood' ? '0i64 - ' : 'i64(0) - ');
  });
  it(`keeps a saved string across reassignment in ${language}`, () => {
    const body =
      'let left = "1"; let right = "0"; const saved = left; left += right; right = saved;';
    for (const source of [
      `${body} console.log(left); console.log(right);`,
      `function swap() { ${body} return right; } console.log(swap());`,
    ]) {
      const written = roundTrip(source, language);
      expect(written).toContain('= left.clone()');
      expect(written).toContain('right = saved.clone()');
    }
  });
  it(`emits a native entry point for an empty ${language} program`, () => {
    expect(roundTrip('', language)).toContain('fn main(');
  });
}

it('transfers each decoded Unicode scalar into its Kova list and reads older helpers', () => {
  const source = [
    '// Universal Translator Unicode scalar operation: ut_scalar_characters',
    runtime.javascript.TextCharacters.replaceAll(
      '@NAME@',
      'ut_scalar_characters'
    ),
    'const items = ut_scalar_characters("AΔ😀");',
    'console.log(items[2]);',
  ].join('\n');
  const written = roundTrip(source, 'kova');
  expect(written).toContain('result->push(own item)');
  const legacy = written.replace('push(own item)', 'push(item)');
  expect(
    meaningDifference(
      translator.toMeta(source, 'javascript'),
      translator.toMeta(legacy, 'kova')
    )
  ).toBe(undefined);
});

it('keeps move as a Kova operand in grouped expressions and call arguments', () => {
  const source =
    'const move = 2; const delta = (move + 1) % 2; console.log(move); console.log(delta);';
  const code = roundTrip(source, 'kova');
  expect(code).toContain('(move + 1)');
});
