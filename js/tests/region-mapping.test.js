import { expect, it } from 'test-anywhere';
import {
  createTranslator,
  grammarLanguageIds,
  machineTargetIds,
  naturalLanguageIds,
} from '../src/index.js';
import { createRegionMapper } from '../src/translation/region-map.js';
import { sourceOrigin } from '../src/translation/source-origins.js';

const translator = createTranslator();
const bytes = (text) => Buffer.from(text, 'utf8');
const spelling = (text, { start, end }) =>
  bytes(text).subarray(start, end).toString();
const translation = (source, from = 'javascript', to = 'python') =>
  translator.translatePartial(source, from, to, {
    fragment: true,
    layout: 'target',
  });

it('keeps mapping rereads out of the public trace and restores tracing afterward', () => {
  const stages = [];
  const reader = createTranslator({ trace: (stage) => stages.push(stage) });
  const result = reader.translatePartial('print(1)\n', 'python', 'ruby');
  expect(result.regionMap.length > 0).toBe(true);
  expect(stages).toEqual([
    'parsed',
    'understood',
    'typed',
    'transformed',
    'adapted',
  ]);
  stages.length = 0;
  reader.toMeta('print(2)\n', 'python');
  expect(stages).toEqual(['parsed', 'understood', 'typed']);
});

it('distinguishes independent statements and repeated names on one physical line', () => {
  const source =
    'const first = 1; console.log(first); const second = 2; console.log(second);';
  const result = translation(source);
  expect(result.complete).toBe(true);
  expect(Array.isArray(result.regionMap)).toBe(true);
  for (const name of ['first', 'second']) {
    const uses = result.regionMap.filter(
      (pair) =>
        spelling(source, pair.source) === name &&
        spelling(result.text, pair.target) === name
    );
    expect(uses.length).toBe(1);
    expect(uses[0].source.start).toBe(
      bytes(source.slice(0, source.indexOf(`(${name})`) + 1)).length
    );
    expect(uses[0].target.start).toBe(
      bytes(result.text.slice(0, result.text.indexOf(`(${name})`) + 1)).length
    );
  }
  const declarations = result.regionMap.filter((pair) =>
    spelling(source, pair.source).startsWith('const ')
  );
  expect(
    declarations.map((pair) => spelling(result.text, pair.target))
  ).toEqual(['first = 1', 'second = 2']);
});

it('maps each declarator separately when the keyword is shared', () => {
  const source = 'const first = 1, second = 2;';
  const result = translation(source);
  expect(result.complete).toBe(true);
  for (const text of ['first = 1', 'second = 2']) {
    const matches = result.regionMap.filter(
      (pair) => spelling(source, pair.source) === text
    );
    expect(matches.map((pair) => spelling(result.text, pair.target))).toEqual([
      text,
    ]);
  }
});

it('maps a nested call with its callee and argument list', () => {
  const source =
    'function add(a, b) { return a + b; }\nconsole.log(add(1, 2));\n';
  const result = translator.translatePartial(source, 'javascript', 'python');
  const nestedCall = result.regionMap.find(
    (pair) => spelling(result.text, pair.target) === 'add(1, 2)'
  );
  expect(nestedCall && spelling(source, nestedCall.source)).toBe('add(1, 2)');
});

it('uses UTF-8 ranges and keeps original indentation and CRLF in wrapped fragments', () => {
  const source = '\r\n\treturn "Привет 🌍";\r\n';
  const result = translation(source, 'c', 'python');
  const text = result.regionMap.filter(
    (pair) => spelling(source, pair.source) === '"Привет 🌍"'
  );
  expect(text.length).toBe(1);
  expect(spelling(result.text, text[0].target)).toBe('"Привет 🌍"');
  expect(text[0].source).toEqual({ start: 10, end: bytes(source).length - 3 });
});

it('excludes nested same-line statements from the region owned by their condition', () => {
  const source = 'if (true) { console.log(1); console.log(2); }';
  const result = translation(source);
  const headers = result.regionMap.filter((pair) =>
    spelling(source, pair.source).startsWith('if ')
  );
  expect(headers.length > 0).toBe(true);
  expect(
    headers.every((pair) => !spelling(source, pair.source).includes('console'))
  ).toBe(true);
  for (const value of ['1', '2']) {
    expect(
      result.regionMap.some(
        (pair) =>
          spelling(source, pair.source) === value &&
          spelling(result.text, pair.target) === value
      )
    ).toBe(true);
  }
});

it('retains precise parser spans without exposing them as semantic fields', () => {
  const source = 'if (true) { console.log(1); console.log(2); }';
  const condition = translator.toMeta(source, 'javascript').main.statements[0];
  const origin = sourceOrigin(condition);
  const written = origin.spans
    .map(([start, end]) => spelling(source, { start, end }))
    .join('');
  expect(written.includes('console')).toBe(false);
  expect(written.startsWith('if (true) {')).toBe(true);
  expect(Object.hasOwn(condition, 'spans')).toBe(false);
});

it('retains many-to-many regions through Bash call lowering and its inverse', () => {
  const source = 'function fib(n) { return n; }\nconsole.log(fib(5));\n';
  const result = translation(source, 'javascript', 'bash');
  const prints = result.regionMap.filter(
    (pair) => spelling(source, pair.source) === 'console.log(fib(5));'
  );
  expect(
    prints
      .map((pair) => spelling(result.text, pair.target))
      .some((text) => text.includes('fib 5'))
  ).toBe(true);
  expect(
    prints
      .map((pair) => spelling(result.text, pair.target))
      .some((text) => text.includes('echo "$REPLY"'))
  ).toBe(true);
  const inverse = translation(result.text, 'bash', 'javascript');
  const call = result.text.indexOf('fib 5');
  const echo = result.text.indexOf('echo "$REPLY"');
  for (const at of [call, echo]) {
    expect(
      inverse.regionMap.some(
        (pair) =>
          pair.source.start <= at &&
          pair.source.end > at &&
          spelling(inverse.text, pair.target).includes('console.log')
      )
    ).toBe(true);
  }
});

it('provides valid semantic regions for all current reader and writer families', () => {
  const source = 'const value = 5;\nconsole.log(value + 2);\n';
  for (const language of [
    ...grammarLanguageIds,
    ...machineTargetIds,
    ...naturalLanguageIds(),
  ]) {
    const forward = translator.translatePartial(
      source,
      'javascript',
      language,
      { layout: 'target' }
    );
    const inverse = translator.translatePartial(
      forward.text,
      language,
      'python',
      { layout: 'target' }
    );
    for (const [before, result] of [
      [source, forward],
      [forward.text, inverse],
    ]) {
      expect({ language, complete: result.complete }).toEqual({
        language,
        complete: true,
      });
      expect(result.regionMap.length > 0).toBe(true);
      for (const pair of result.regionMap) {
        expect(
          pair.source.start >= 0 && pair.source.end <= bytes(before).length
        ).toBe(true);
        expect(
          pair.target.start >= 0 && pair.target.end <= bytes(result.text).length
        ).toBe(true);
        expect(spelling(before, pair.source).trim().length > 0).toBe(true);
        expect(spelling(result.text, pair.target).trim().length > 0).toBe(true);
        expect(spelling(before, pair.source).includes('\ufffd')).toBe(false);
        expect(spelling(result.text, pair.target).includes('\ufffd')).toBe(
          false
        );
      }
    }
  }
});

it('keeps equal operands separate when SQL inlines a literal elsewhere', () => {
  const source = [
    'function delta(a, b) {',
    '    return a - b + 17;',
    '}',
    'const alpha = 17;',
    'const beta = 23;',
    'console.log(delta(alpha, beta));',
    'console.log(delta(beta, alpha));',
    'console.log(17 - 17);',
    'console.log(17 - 17); console.log(17 - 17);',
    '',
  ].join('\n');
  const result = translator.translatePartial(source, 'javascript', 'sql', {
    layout: 'target',
  });
  expect(result.complete).toBe(true);
  const inputs = [...source.matchAll(/\b17\b/gu)].map((m) => m.index);
  const outputs = [...result.text.matchAll(/\b17\b/gu)].map((m) => m.index);
  expect(outputs.length).toBe(9);
  const links = result.regionMap
    .filter(
      (p) =>
        spelling(source, p.source) === '17' &&
        spelling(result.text, p.target) === '17'
    )
    .map((p) => [
      inputs.indexOf(p.source.start),
      outputs.indexOf(p.target.start),
    ]);
  expect(links).toEqual([
    [0, 1],
    [0, 2],
    [1, 0],
    [2, 3],
    [3, 4],
    [4, 5],
    [5, 6],
    [6, 7],
    [7, 8],
  ]);
});

it('follows each argument through reordered and repeated SQL parameter uses', () => {
  const source = [
    'function delta(a, b) { return b - a + b; }',
    'function same(n) { return n; }',
    'const alpha = 17;',
    'const beta = 23;',
    'console.log(delta(alpha, alpha));',
    'console.log(delta(beta, alpha));',
    'console.log(same(alpha));',
    '',
  ].join('\n');
  const result = translator.translatePartial(source, 'javascript', 'sql', {
    layout: 'target',
  });
  expect(result.complete).toBe(true);
  const inverse = translator.translatePartial(
    result.text,
    'sql',
    'javascript',
    {
      layout: 'target',
    }
  );
  expect(inverse.complete).toBe(true);
  const references = (text) =>
    [...text.matchAll(/alpha/gu)].slice(1).map((m) => m.index);
  const targets = references(inverse.text);
  expect(targets.length).toBe(6);
  const links = references(source).map((start) => {
    const uses = result.regionMap.filter(
      (p) => p.source.start === start && p.source.end === start + 5
    );
    return targets.flatMap((at, i) =>
      inverse.regionMap.some(
        (p) =>
          p.target.start === at &&
          p.target.end === at + 5 &&
          uses.some(
            (q) =>
              q.target.start === p.source.start && q.target.end === p.source.end
          )
      )
        ? [i]
        : []
    );
  });
  expect(links).toEqual([[1], [0, 2], [3, 4], [5]]);
});

it('preserves whole compound arguments and their separate operands through SQL', () => {
  const source = [
    'function delta(alpha, beta) { return beta - alpha + beta; }',
    'const alpha = 17;',
    'const beta = 23;',
    'console.log(delta(0 - alpha, 0 - alpha));',
    'console.log(delta(beta, alpha));',
    '',
  ].join('\n');
  const options = { layout: 'target' };
  const forward = translator.translatePartial(
    source,
    'javascript',
    'sql',
    options
  );
  const inverse = translator.translatePartial(
    forward.text,
    'sql',
    'javascript',
    options
  );
  expect(forward.complete && inverse.complete).toBe(true);
  const argumentsAt = (text) =>
    [...text.matchAll(/0 - alpha/gu)].map((m) => m.index);
  const inputs = argumentsAt(source);
  const leaves = argumentsAt(inverse.text).flatMap((at) => [
    [at, at + 1],
    [at + 4, at + 9],
  ]);
  expect(inputs.length).toBe(2);
  expect(leaves.length).toBe(6);
  function links(start, end) {
    const uses = forward.regionMap.filter(
      (p) => p.source.start === start && p.source.end === end
    );
    return leaves.flatMap(([a, b], i) =>
      inverse.regionMap.some(
        (q) =>
          q.target.start === a &&
          q.target.end === b &&
          uses.some(
            (p) =>
              p.target.start === q.source.start && p.target.end === q.source.end
          )
      )
        ? [i]
        : []
    );
  }
  expect(inputs.map((at) => links(at, at + 9))).toEqual([
    [2, 3],
    [0, 1, 4, 5],
  ]);
  expect(inputs.map((at) => links(at, at + 1))).toEqual([[2], [0, 4]]);
  expect(inputs.map((at) => links(at + 4, at + 9))).toEqual([[3], [1, 5]]);
});

it('keeps cached call origins intact during SQL identity substitution', () => {
  const source =
    'function same(n) { return n; }\nconst alpha = 17;\nconsole.log(same(alpha));\nconsole.log(same(alpha));\n';
  const sql = translation(source, 'javascript', 'sql');
  expect(sql.complete).toBe(true);
  const program = translator.toMeta(source, 'javascript');
  const call = program.main.statements[1].value;
  const origin = sourceOrigin(call);
  const map = createRegionMapper({
    parseFragment: (text, language) => ({
      program: text === source ? program : translator.toMeta(text, language),
    }),
  });
  const regions = map(source, sql.text, 'javascript', 'sql', sql.lineMap);
  expect(regions).toEqual(sql.regionMap);
  expect(sourceOrigin(call)).toEqual(origin);
});

it('maps both SQL bindings when a helper returns its second parameter', () => {
  const source =
    'function second(a, b) { return b; }\nconst alpha = 17;\nconsole.log(second(alpha, alpha));\n';
  const sql = translation(source, 'javascript', 'sql');
  expect(sql.complete).toBe(true);
  const links = sql.regionMap
    .filter((p) => spelling(source, p.source) === 'alpha')
    .map((p) => [p.source.start, p.target.start]);
  expect(links).toEqual([
    [source.indexOf('alpha,'), sql.text.indexOf('v_alpha, v_b, v_utresult')],
    [source.lastIndexOf('alpha'), sql.text.indexOf('v_alpha, v_utresult')],
  ]);
});

it('keeps the full source span of a terminated expression statement', () => {
  for (const [language, source] of [
    ['javascript', 'console.log(42);'],
    ['rust', 'fn main() { println!("{}", 42); }'],
  ]) {
    const statement = translator.toMeta(source, language).main.statements[0];
    const { spans } = sourceOrigin(statement);
    expect(source.slice(spans[0][0], spans.at(-1)[1])).toBe(
      language === 'rust' ? 'println!("{}", 42);' : source
    );
  }
});
