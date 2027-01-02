import { expect, it } from 'test-anywhere';
import { createTranslator } from '../src/index.js';

const translator = createTranslator();
const literal = '/^[A-Za-z0-9_-]+$/u';
const declaration = `const pattern = ${literal};`;
const sigil = String.raw`~r/\A[A-Za-z0-9_-]+\z/u`;
const translate = (source, to = 'elixir', from = 'typescript') =>
  translator.translate(source, from, to, { allOrNothing: true });

it('round trips a regex literal with strict end-of-input matching', () => {
  expect(translate(declaration, 'typescript').trim()).toBe(declaration);
  const output = translate(declaration);
  expect(output.trim()).toBe(`pattern = ${sigil}`);
  expect(translate(output, 'typescript', 'elixir')).toContain(literal);
});

it('restores a standalone regex name reserved in Agda', () => {
  const agda = translate(declaration, 'agda');
  expect(agda).toContain('f-patternValue : IO');
  const readback = translate(agda, 'javascript', 'agda');
  expect(readback).toContain('function pattern(subject)');
});

it('translates local, module-level and inline regex tests', () => {
  const header = 'function valid(value: string): boolean {';
  const body = 'return pattern.test(value);\n}';
  for (const source of [
    `${header}\n${declaration}\n${body}`,
    `${declaration}\n${header}\n${body}`,
    `${header}\n${body}\n${declaration}`,
    `${header}\nreturn ${literal}.test(value);\n}`,
  ]) {
    const output = translate(source);
    expect(output).toContain(sigil);
    expect(output).toContain('Regex.match?(');
    expect(translate(output, 'typescript', 'elixir')).toContain('.test(value)');
  }
});

it('follows immutable regex aliases without accepting other members', () => {
  const source = `function valid(value: string): boolean {
  ${declaration}
  const first = pattern;
  const second = first;
  return second.test(value);
}`;
  expect(translate(source)).toContain('Regex.match?(second, value)');
  for (const target of ['sql', 'python', 'elixir']) {
    const output = translate(source, target);
    expect(translate(output, 'javascript', target)).toContain('valid(value)');
    expect(() => translate(source.replace('.test(', '.exec('), target)).toThrow(
      /Unsupported regex call second.exec .*line 5/u
    );
    expect(() => translate(source.replace('.test(', '('), target)).toThrow(
      /Unsupported regex call second on .*line 5/u
    );
  }
});

it('emits ASCII atom tests without an unavailable Unicode flag in ES5', () => {
  const es5 = translate(declaration, 'javascript@es5');
  expect(es5).toContain(literal.slice(0, -1));
  expect(es5).not.toContain(literal);
});

it('reports the unsupported regex and its source line', () => {
  expect(() => translate('const n = 1;\nconst pattern = /a/g;')).toThrow(
    /Unsupported regex literal \/a\/g.*line 2/u
  );
});

it('still parses chained division', () => {
  expect(translate('const ratio = 18 / 3 / 2;')).toContain('18 / 3 / 2');
});

it('identifies dangling regex calls with the pattern and line', () => {
  for (const call of ['p.exec(value)', 'p.test()', '/^a$/.exec(value)']) {
    const input = `function valid(value: string): boolean {
  const p = /^a$/;
  return ${call};
}`;
    for (const target of ['python', 'elixir', 'sql']) {
      expect(() => translate(input, target)).toThrow(
        /Unsupported regex call .*\/\^a\$\/.*line 3/u
      );
    }
    expect(translate(input, 'typescript')).toContain(call);
  }
});

it('reports the pattern and use site for unsupported first-class regex values', () => {
  for (const input of [
    'function get() {\n  return /^a$/;\n}',
    'const p = /^a$/;\nfunction get() { return p; }',
    'function get() { const p = /^a$/;\n  return p;\n}',
  ]) {
    for (const target of ['python', 'sql']) {
      expect(() => translate(input, target)).toThrow(
        /Unsupported regex value .*\/\^a\$\/.*line 2/u
      );
    }
    expect(translate(input, 'typescript')).toContain('/^a$/');
  }
});

it('types Kova numeric counters and printed literals and imports UTF-8 helpers', () => {
  const program = translate(
    `function valid(value: string): boolean { return ${literal}.test(value); }
    if (valid("abc")) { console.log(1); } else { console.log(-1); }`,
    'kova'
  );
  expect(program).toContain('import std::utf8');
  expect(program).toContain('i64(utf8::count(text))');
  expect(program).toContain('var run: i64 = 0');
  expect(program).toContain('${i64(-1)}');
  const js = translate(program, 'javascript', 'kova');
  expect(js).toContain('console.log(-1)');
  expect(js).toContain('console.log(1)');
});

it('types Blood counters and numeric interpolations without losing the value', () => {
  const program = translate(
    `function valid(value: string): boolean { return ${literal}.test(value); }
    if (valid("abc")) { console.log(1.25); } else { console.log(-1); }`,
    'blood'
  );
  expect(program).toContain('let run: i64 = 0');
  expect(program).toContain('${-1i64}');
  expect(program).toContain('${1.25f64}');
  const js = translate(program, 'javascript', 'blood');
  expect(js).toContain('console.log(-1)');
  expect(js).toContain('console.log(1.25)');
});

it('reports unsupported regex properties before removing their bindings', () => {
  for (const input of [
    'const p = /^a$/;\nfunction get() { return p.source; }',
    'function get() { const p = /^a$/;\n  return p.flags;\n}',
    'function get() {\n  return /^a$/.source;\n}',
  ]) {
    for (const target of ['python', 'elixir']) {
      expect(() => translate(input, target)).toThrow(
        /Unsupported regex property .* on \/\^a\$\/.*line 2/u
      );
    }
    expect(translate(input, 'typescript')).toContain(
      input.includes('.flags') ? '.flags' : '.source'
    );
  }
});

it('inlines only lexically captured regex values into Elixir functions', () => {
  const getter = 'function get() { return pattern; }';
  for (const source of [
    `${declaration}\n${getter}`,
    `${getter}\n${declaration}`,
  ]) {
    const output = translate(source);
    expect(output).toContain(`def get() do\n        ${sigil}`);
    expect(output).not.toContain('pattern =');
    expect(translate(source, 'typescript')).toContain('return pattern;');
  }
  const shadow = 'function get(pattern: string): string { return pattern; }';
  expect(translate(`${declaration}\n${shadow}`)).toContain(
    'def get(pattern) do\n        pattern'
  );
  expect(() =>
    translate(`let pattern = /^a$/;\npattern = /^b$/;\n${getter}`)
  ).toThrow(/Unsupported regex capture .*\/\^b\$\/.*line 3/u);
});

it('preserves independent regex declarations with the same pattern as a test', () => {
  for (const receiver of ['pattern', literal]) {
    const source = `const extra = ${literal}; ${receiver === 'pattern' ? declaration : ''}
function test(v: string): boolean { return ${receiver}.test(v); }`;
    const output = translate(source);
    expect(output).toContain(`extra = ${sigil}`);
    expect(output).not.toContain('pattern =');
    expect(output).toContain(`Regex.match?(${sigil}, v)`);
  }
});

it('ignores shadowing parameters when checking regex uses in main', () => {
  const source = `${declaration}
function get() { return pattern; }
function echo(pattern: string): string { return pattern; }`;
  expect(translate(source)).not.toContain('pattern =');
  const output = translate(`${source}\nconst valid = pattern.test("abc");`);
  expect(output).toContain(`pattern = ${sigil}`);
  expect(output).toContain('Regex.match?(pattern, "abc")');
});

it('reads a multiline regex initializer used by an exported validator', () => {
  const source = `const pattern: RegExp =
  ${literal};
export function valid(value: string): boolean { return pattern.test(value); }`;
  const output = translate(source);
  expect(output).toContain('def valid(value) do');
  expect(output).toContain(`Regex.match?(${sigil}, value)`);
  expect(output).not.toContain('pattern =');
  expect(() => translate(source.replace(literal, '/a/g'))).toThrow(
    /Unsupported regex literal \/a\/g.*line 2/u
  );
});

it('translates a standalone regex to a parameterized SQL predicate', () => {
  const sql = translate(declaration, 'sql');
  expect(sql).toContain(':subject');
  const js = translate(sql, 'javascript', 'sql');
  expect(js).toContain('function pattern(subject)');
  expect(js).toContain(`return ${literal}.test(subject)`);
});

it('locates computed regex properties and subjects needing JS coercion', () => {
  for (const [operation, reason] of [
    ['alias["test"](value)', 'computed property on'],
    ['alias[0]', 'computed property on'],
    ...['42', '40 + 2', 'true', '[0]', 'pattern', 'alias.test(value)'].map(
      (subject) => [`alias.test(${subject})`, 'test with non-text subject on']
    ),
  ]) {
    const source = `function valid(value: string): boolean {
  ${declaration}
  const alias = pattern;
  return ${operation};
}`;
    for (const target of ['elixir', 'python', 'sql']) {
      expect(() => translate(source, target)).toThrow(
        `Unsupported regex ${reason} ${literal} (line 4)`
      );
    }
    expect(translate(source, 'typescript')).toContain(literal);
  }
});

it('infers a string on Elixir readback without replacing numeric subjects', () => {
  const source = `function valid(value: string): boolean {
  ${declaration}
  return pattern.test(value);
}`;
  const untyped = source.replace('value: string', 'value');
  const typed = 'function valid(value: string): boolean';
  expect(translate(translate(source), 'typescript', 'elixir')).toContain(typed);
  expect(translate(untyped, 'typescript')).toContain(typed);
  for (const type of ['number', 'boolean', 'number[]']) {
    const annotated = source.replace('value: string', `value: ${type}`);
    expect(translate(annotated, 'typescript')).toContain(`value: ${type}`);
    expect(() => translate(annotated)).toThrow(
      `Unsupported regex test with non-text subject on ${literal} (line 3)`
    );
  }
  expect(() => translate(`${untyped}\nconsole.log(valid(42));`)).toThrow(
    `Unsupported regex test with non-text subject on ${literal} (line 3)`
  );
  expect(translate(`${untyped}\nconsole.log(valid("ok"));`)).toContain(
    'Regex.match?(pattern, value)'
  );
});
