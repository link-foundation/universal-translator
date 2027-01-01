import { isDeepStrictEqual } from 'node:util';
import { readFileSync } from 'node:fs';
import { expect, it } from 'test-anywhere';
import {
  createTranslator,
  checkEquivalence,
  reconstructConcrete,
} from '../src/index.js';
import {
  application,
  growth,
  itemGrowth,
  prefix,
  libraryPrefixes,
  network,
  characterInput,
  filesystem,
} from '../src/meta/agda-equations.js';
import samples from '../../rust/tests/fixtures/agda-actions.json' with { type: 'json' };
import programs from '../../rust/tests/fixtures/agda-programs.json' with { type: 'json' };
const translator = createTranslator();
for (const [file, body] of Object.entries(samples)) {
  it(`reads and writes typed Agda expressions for ${file}`, () => {
    const source = readFileSync(
      new URL(`../../examples/programs/${file}`, import.meta.url),
      'utf8'
    );
    const checked = checkEquivalence(translator, {
      source,
      from: file.endsWith('.py') ? 'python' : 'javascript',
      to: 'agda',
    });
    expect(checked.equivalent).toBe(true);
    expect(checked.translation.endsWith(body)).toBe(true);
  });
}
it('combines mutable arrays with functions and re-reads changed Agda operands', () => {
  const source =
    'function twice(n) { return n + n; } const items = [3, 7]; items[1] = twice(items[0]); for (const item of items) { console.log(item); }';
  const checked = checkEquivalence(translator, {
    source,
    from: 'javascript',
    to: 'agda',
  });
  expect(checked.equivalent).toBe(true);
  const changed = checked.translation.replace('(pos 7)', '(pos 47)');
  expect(
    translator.toMeta(changed, 'agda').main.statements[0].value.elements[1]
      .value
  ).toBe(47);
  expect(() =>
    translator.toMeta(
      changed.replace('(replace v-items', '(skip v-items'),
      'agda'
    )
  ).toThrow();
});

it('dispatches renamed methods with different field updates', () => {
  const source = readFileSync(
    new URL(
      '../../examples/programs/objects-and-concurrency/classes.js',
      import.meta.url
    ),
    'utf8'
  )
    .replaceAll('Counter', 'Scale')
    .replaceAll('increase', 'multiply')
    .replaceAll('value', 'factor')
    .replace(' + amount', ' * amount');
  const checked = checkEquivalence(translator, {
    source,
    from: 'javascript',
    to: 'agda',
  });
  expect(checked.equivalent).toBe(true);
  expect(checked.translation.includes('multiply')).toBe(true);
});

it('reads branches with early returns and long flat Agda actions within the reader limits', () => {
  const actions = (count) =>
    `let i = 0;\n${'i = i + 1;\n'.repeat(
      count
    )}while (i < 113) { i = i + 1; } console.log(i);`;
  for (const source of [
    'function f(x) { if (x < 1) { return 0; } else { return 1; } } console.log(f(2));',
    actions(112),
  ]) {
    const checked = checkEquivalence(translator, {
      source,
      from: 'javascript',
      to: 'agda',
    });
    expect(checked.equivalent).toBe(true);
    expect(() =>
      translator.toMeta(
        checked.translation.replace(
          '(execute ',
          `(execute ${'(next '.repeat(170)}`
        ),
        'agda'
      )
    ).toThrow();
  }
  const large = translator.toMeta(actions(170), 'javascript');
  expect(() =>
    translator.fromMeta(large, 'agda', { from: 'javascript' })
  ).toThrow();
});

it('distinguishes Unicode scalars from encoded bytes in Agda', () => {
  const { source } = JSON.parse(
    readFileSync(
      new URL('../../examples/rosetta/832.json', import.meta.url),
      'utf8'
    )
  );
  const checked = checkEquivalence(translator, {
    source,
    from: 'javascript',
    to: 'agda',
  });
  expect(checked.equivalent).toBe(true);
  expect(checked.translation.includes('(byteCount (fetch v-text))')).toBe(true);
  expect(checked.translation.includes('(scalarCount (fetch v-text))')).toBe(
    true
  );
});

it('reads long Agda arrays in order and requires the joining helper', () => {
  const { source } = JSON.parse(
    readFileSync(
      new URL('../../examples/rosetta/20632.json', import.meta.url),
      'utf8'
    )
  );
  const checked = checkEquivalence(translator, {
    source,
    from: 'javascript',
    to: 'agda',
  });
  expect(checked.equivalent).toBe(true);
  expect(checked.translation).toContain('(joinChunks (joinChunks ');
  const missing = checked.translation.replace('appendChunk [] ys = ys', '');
  expect(() => translator.toMeta(missing, 'agda')).toThrow();
});

it('bounds Agda list tails separately from arbitrary nesting', () => {
  const chain = (head, n) => `${`(${head} a `.repeat(n)}empty${')'.repeat(n)}`;
  expect(application(chain('cons', 512))[0]).toBe('cons');
  expect(() => application(chain('cons', 513))).toThrow();
  expect(() => application(chain('next', 161))).toThrow();
  expect(() => application(chain('other', 100))).toThrow();
});

it('consumes quoted Agda arguments once and rejects malformed escapes', () => {
  const token = String.raw`"a \"(b)\" \\ \n\r\t λ"`;
  expect(application(`  (asText ${token}) `)).toEqual(['asText', token]);
  for (const source of [
    String.raw`(asText "oops\q")`,
    '"open' + '\\',
    `"${'\\"'.repeat(64)}`,
  ]) {
    expect(() => application(source)).toThrow();
  }
});

it('preserves C argument indexing and exit status in Agda', () => {
  const source = readFileSync(
    new URL(
      '../../examples/programs/library/c-command-line.c',
      import.meta.url
    ),
    'utf8'
  );
  const options = { source, from: 'c', to: 'agda' };
  const { equivalent, translation } = checkEquivalence(translator, options);
  expect(equivalent).toBe(true);
  expect(translation).toContain(
    'main = (executeStatus (local Texts (programArguments)'
  );
  expect(
    checkEquivalence(translator, {
      ...options,
      translation: translation.replace('(pos 7)', '(pos 4)'),
    }).equivalent
  ).toBe(false);
  expect(() =>
    translator.toMeta(
      translation.replace('(programArguments)', '(arguments)'),
      'agda'
    )
  ).toThrow();
});

for (const [file, from] of [
  ['array-growth.js', 'javascript'],
  ['empty-array-growth.rs', 'rust'],
]) {
  it(`round-trips integer append in ${file} and requires its Agda helper`, () => {
    const source = readFileSync(
      new URL(`../../examples/programs/collections/${file}`, import.meta.url),
      'utf8'
    );
    const checked = checkEquivalence(translator, { source, from, to: 'agda' });
    expect(checked.equivalent).toBe(true);
    expect(checked.translation).toContain(
      '(appendInt v-values (integer (pos 3)))'
    );
    const missing = checked.translation.replace(growth, '');
    expect(() => translator.toMeta(missing, 'agda')).toThrow();
  });
}

it('appends text and tiny reals alongside integers in Agda', () => {
  const source = [
    'const names = ["appendInt"];',
    'names.push("blue");',
    'const measures = [2.0];',
    'measures.push(-0.0000000125);',
    'const ids = [1];',
    'ids.push(2);',
    'console.log(names[1]);',
    'console.log(measures[1]);',
    'console.log(ids[1]);',
  ].join('\n');
  const { equivalent, translation } = checkEquivalence(translator, {
    source,
    from: 'javascript',
    to: 'agda',
  });
  expect(equivalent).toBe(true);
  expect(translation).toContain('(appendItem v-names (string "blue"))');
  expect(translation).toContain('0.0000000125');
  expect(translation).toContain('(appendInt v-ids');
  for (const helper of [growth, itemGrowth]) {
    expect(() =>
      translator.toMeta(translation.replace(helper, ''), 'agda')
    ).toThrow();
  }
});

it('ignores Agda helper names inside list elements', () => {
  const source =
    'const names = ["appendInt"]; names.push("appendItem"); console.log(names[1]);';
  const { equivalent, translation } = checkEquivalence(translator, {
    source,
    from: 'javascript',
    to: 'agda',
  });
  expect(equivalent).toBe(true);
  expect(translation.includes(growth)).toBe(false);
  expect(translation).toContain(itemGrowth);
});

it('preserves negated Agda map membership and the lookup key', () => {
  const source = readFileSync(
    new URL(
      '../../examples/programs/collections/empty-collections.js',
      import.meta.url
    ),
    'utf8'
  );
  const options = { source, from: 'javascript', to: 'agda' };
  const { equivalent, translation } = checkEquivalence(translator, options);
  expect(equivalent).toBe(true);
  expect(translation).toContain(
    '(notB (mapHas (fetch v-colors) (string "blue")))'
  );
  expect(
    checkEquivalence(translator, {
      ...options,
      translation: translation.replace('"blue"', '"red"'),
    }).equivalent
  ).toBe(false);
});

for (const [file, from] of Object.entries(programs)) {
  it(`round-trips lowered arithmetic and standard IO through Agda for ${file}`, () => {
    const source = readFileSync(
      new URL(`../../examples/programs/${file}`, import.meta.url),
      'utf8'
    );
    const { equivalent, translation } = checkEquivalence(translator, {
      source,
      from,
      to: 'agda',
    });
    expect(equivalent).toBe(true);
    if (file.includes('-stream')) {
      expect(translation).toContain('(readByte)');
      expect(translation).toContain('(writeByte ');
      expect(() =>
        translator.toMeta(
          translation.replace('then -1 else', 'then 0 else'),
          'agda'
        )
      ).toThrow();
    }
    if (['perl', 'ruby', 'python'].includes(from)) {
      expect(translation).toContain('(notEqualB (lessI ');
      expect(() =>
        translator.toMeta(
          translation.replace('notEqualBOp = (/=)', 'notEqualBOp = (==)'),
          'agda'
        )
      ).toThrow();
    }
  });
}

for (const [source, from, operation] of [
  ['SELECT title FROM books;', 'sql', 'project'],
  ['from entry in books select entry.Title;', 'csharp', 'defer'],
]) {
  it(`preserves the ${from} projection and evaluation mode in Agda`, () => {
    const options = { source, from, to: 'agda' };
    const { equivalent, translation } = checkEquivalence(translator, options);
    expect(equivalent).toBe(true);
    expect(translation).toContain(`select v-books = ${operation} (λ`);
    const changed = translation.replace(/"[Tt]itle"/u, '"author"');
    expect(
      checkEquivalence(translator, { ...options, translation: changed })
        .equivalent
    ).toBe(false);
    expect(() =>
      translator.toMeta(translation.replace(') v-books', ') v-films'), 'agda')
    ).toThrow();
  });
}

it('does not discard a filter when projecting an Agda field', () => {
  expect(() =>
    translator.translate(
      'SELECT title FROM books WHERE age > 8;',
      'sql',
      'agda'
    )
  ).toThrow();
});

for (const [source, operators] of [
  [
    'const x = 7; console.log(x + 2.5); console.log(x < 2.5);',
    ['addF', 'lessF', 'toFloat'],
  ],
  [
    'const x = 7.5; console.log(x % 2.5); console.log(x ** 2.5); console.log(x === 7.5);',
    ['remainderF', 'powerF', 'equalF'],
  ],
  ['const x = true; console.log(x === false);', ['equalB']],
  [
    'const x = 7; console.log(x ** 2); console.log(-x); console.log(x - 9);',
    ['powerI', 'negateI', 'subtractI'],
  ],
]) {
  it(`selects typed Agda actions for ${operators.join(', ')}`, () => {
    const result = checkEquivalence(translator, {
      source,
      from: 'javascript',
      to: 'agda',
    });
    expect(result.equivalent).toBe(true);
    const main = result.translation.split('main = ')[1];
    for (const op of operators) {
      expect(main).toContain(`(${op} `);
    }
    const changed = result.translation.replace(
      'powerFOp = (**)',
      'powerFOp = (*)'
    );
    expect(changed === result.translation).toBe(false);
    expect(() => translator.toMeta(changed, 'agda')).toThrow();
  });
}
it('checks Agda promotion operands and comparison semantics', () => {
  const request = {
    source: 'const x = 7; console.log(x < 2.5);',
    from: 'javascript',
    to: 'agda',
  };
  const { translation } = checkEquivalence(translator, request);
  expect(() =>
    translator.toMeta(
      translation.replace('(toFloat (fetch v-x))', '(toFloat (decimal 7.0))'),
      'agda'
    )
  ).toThrow();
  const changed = translation.replace('(lessF (toFloat', '(greaterF (toFloat');
  expect(
    checkEquivalence(translator, { ...request, translation: changed })
      .equivalent
  ).toBe(false);
});

it('maps each fetch on shared Agda lines to its own argument in both directions', () => {
  const source =
    'function delta(x, y) {\n    return x - y;\n}\nconst alpha = 17;\nconsole.log(delta(alpha, alpha));\nconsole.log(alpha - alpha);\n';
  const options = { layout: 'target' };
  const forward = translator.translatePartial(
    source,
    'javascript',
    'agda',
    options
  );
  const back = translator.translatePartial(
    forward.text,
    'agda',
    'javascript',
    options
  );
  const references = (text) =>
    [...text.matchAll(/\b(?:x|y|alpha)\b/gu)]
      .filter(
        (m) =>
          !/^(?:function|const)/u.test(
            text.slice(0, m.index).split('\n').at(-1)
          )
      )
      .map((m) => ({ start: m.index, end: m.index + m[0].length }));
  const inputs = references(source);
  const outputs = references(back.text);
  const fetches = [
    ...forward.text.matchAll(/(?<=\(fetch )v-(?:x|y|alpha)\b/gu),
  ];
  expect(fetches.length).toBe(6);
  for (const [i, m] of fetches.entries()) {
    const start = Buffer.byteLength(forward.text.slice(0, m.index));
    const range = { start, end: start + m[0].length };
    expect(
      forward.regionMap.some((pair) =>
        isDeepStrictEqual(pair, { source: inputs[i], target: range })
      )
    ).toBe(true);
    expect(
      back.regionMap.some((pair) =>
        isDeepStrictEqual(pair, { source: range, target: outputs[i] })
      )
    ).toBe(true);
  }
});

it('uses decimal output for fractions below one tenth and reads the previous Agda library', () => {
  const source = 'console.log(0.0625);';
  const code = translator.translate(source, 'javascript', 'agda');
  expect(code).toContain('Numeric.showFFloat Nothing');
  expect(code).toContain('Numeric.showEFloat Nothing');
  const old = libraryPrefixes[1] + code.slice(prefix.length);
  expect(old).toContain('else show x)');
  expect(translator.translate(old, 'agda', 'javascript')).toBe(
    translator.translate(code, 'agda', 'javascript')
  );
  expect(() =>
    translator.toMeta(code.replace('1e-6', '1e-3'), 'agda')
  ).toThrow();
});

it('accepts the previous Agda line reader and requires the character helper', () => {
  const lines =
    "import { readLine } from './common-library.mjs';\nconsole.log(readLine());\n";
  const code = translator.translate(lines, 'javascript', 'agda');
  expect(code.startsWith(prefix)).toBe(true);
  expect(code).not.toContain('fmap head');
  expect(code).not.toContain('tail xs,head xs');
  expect(code.match(/error "empty collection"/gu).length).toBe(4);
  expect(code).toContain('x1 >= toInteger (T.length x0) then T.empty');
  for (const previous of libraryPrefixes.slice(3)) {
    expect(previous).toContain('fmap head');
    expect(previous).toContain('tail xs,head xs');
  }
  for (const previous of libraryPrefixes.slice(2)) {
    const old = previous + code.slice(prefix.length);
    expect(previous).not.toContain(
      'x1 >= toInteger (T.length x0) then T.empty'
    );
    expect(translator.translate(old, 'agda', 'javascript')).toContain(
      'readLine()'
    );
  }
  expect(() =>
    translator.toMeta(code.replace('x:_ -> x', 'x:_ -> 0'), 'agda')
  ).toThrow();
  const chars = translator.translate(
    lines.replaceAll('readLine', 'readCharacter'),
    'javascript',
    'agda'
  );
  expect(chars).toContain(characterInput);
  expect(() =>
    translator.toMeta(chars.replace(characterInput, ''), 'agda')
  ).toThrow();
});

it('requires exactly the Agda runtime bindings used by filesystem calls', () => {
  const source = `import { isFile } from './common-library.mjs';
console.log(isFile("x"));
`;
  const program = translator.translate(source, 'javascript', 'agda');
  expect(program).toContain(filesystem);
  expect(() =>
    translator.toMeta(program.replace(filesystem, ''), 'agda')
  ).toThrow();
  expect(() =>
    translator.toMeta(
      program.replace(filesystem, () => filesystem + filesystem),
      'agda'
    )
  ).toThrow();
});

it('retains Agda action comments across function and main continuations', () => {
  const source = `function plus(a) {
  // π 😀 ) = "
  const value = 5;
  // 漢字 β
  return a + value;
}
// outer
console.log(plus(2));
// end`;
  const written = translator.translate(source, 'javascript', 'agda');
  for (const input of [written, written.replaceAll('\n', '\r\n')]) {
    const program = translator.toMeta(input, 'agda');
    const { syntax } = program.layout;
    expect(reconstructConcrete(syntax)).toBe(input);
    const comments = syntax.children.filter((t) => t.type === 'comment');
    expect(comments.map((t) => t.text)).toEqual([
      '-- π 😀 ) = "',
      '-- 漢字 β',
      '-- outer',
      '-- end',
    ]);
    const fn = program.functions[0].body.statements;
    const main = program.main.statements;
    for (const [i, item] of [fn[0], fn[2], main[0], main[2]].entries()) {
      const { start, end, text } = comments[i];
      expect(item.kind).toBe('Comment');
      expect(item.text).toBe(text.slice(3));
      expect([item.layout.start, item.layout.end]).toEqual([start, end]);
    }
    expect(translator.fromMeta(program, 'agda')).toBe(written);
  }
});

it('attaches Unicode comments to the corresponding Agda signature', () => {
  const source = `// file = (

// α = ("
  // β 😀
function first(n) {
  const value = n + 1;
  return value;
}
// 第二
function second(n) {
  const value = n + 2;
  return value;
}
console.log(second(first(2)));`;
  const written = translator.translate(source, 'javascript', 'agda');
  for (const input of [written, written.replaceAll('\n', '\r\n')]) {
    const program = translator.toMeta(input, 'agda');
    expect(program.comments).toEqual(['file = (']);
    expect(program.functions.map((fn) => fn.comments)).toEqual([
      ['α = ("', 'β 😀'],
      ['第二'],
    ]);
    expect(reconstructConcrete(program.layout.syntax)).toBe(input);
    expect(translator.fromMeta(program, 'agda')).toBe(written);
  }
});

it('keeps multiline Agda notes grouped while tokenizing their physical lines', () => {
  const source = `/* α
 π */

/* 中文
 😃 */
function plus(a) {
/* 日本\r\n\n  🌸 */
// next
return a + 1;
}
console.log(plus(5));`;
  const written = translator.translate(source, 'javascript', 'agda');
  const program = translator.toMeta(written, 'agda');
  const fn = program.functions[0];
  const [note, next] = fn.body.statements;
  expect(program.comments).toEqual(['α\n π']);
  expect(fn.comments).toEqual(['中文\n 😃']);
  expect(note.text).toBe('日本\r\n\n  🌸');
  expect(next.text).toBe('next');
  const { syntax } = program.layout;
  expect(reconstructConcrete(syntax)).toBe(written);
  const tokens = syntax.children.filter((child) => child.type === 'comment');
  expect(tokens.map((child) => child.text)).toEqual([
    '-- α',
    '--  π',
    '-- 中文',
    '--  😃',
    '-- 日本',
    '-- ',
    '--   🌸',
    '-- next',
  ]);
  for (const [owner, first, last] of [
    [program, 0, 1],
    [fn, 2, 3],
    [fn.body, 4, 6],
  ]) {
    const ref = owner.layout.references[0];
    expect([ref.start, ref.end]).toEqual([
      tokens[first].start,
      tokens[last].end,
    ]);
  }
  expect(translator.fromMeta(program, 'agda')).toBe(written);
});

it('Agda preserves a negative literal passed to a pure function', () => {
  const task = JSON.parse(
    readFileSync(
      new URL('../../examples/rosetta/552.json', import.meta.url),
      'utf8'
    )
  );
  for (const [from, source] of [
    ['javascript', task.source],
    ['rust', task.sources.rust],
  ]) {
    const options = { source, from, to: 'agda' };
    const { equivalent, translation } = checkEquivalence(translator, options);
    expect(equivalent).toBe(true);
    expect(translation.includes('(integer (negsuc 2))')).toBe(true);
    const changed = translation.replace('(negsuc 2)', '(pos 3)');
    expect(
      checkEquivalence(translator, { ...options, translation: changed })
        .equivalent
    ).toBe(false);
  }
});

for (const id of [10032, 132, 977, 13560, 13856, 2998, 5859, 13943]) {
  it(`preserves sequential Agda loop actions for Rosetta ${id}`, () => {
    const { source } = JSON.parse(
      readFileSync(
        new URL(`../../examples/rosetta/${id}.json`, import.meta.url),
        'utf8'
      )
    );
    const rust = translator.translate(source, 'javascript', 'rust');
    for (const [from, input] of [
      ['javascript', source],
      ['rust', rust],
    ]) {
      const checked = checkEquivalence(translator, {
        source: input,
        from,
        to: 'agda',
      });
      expect(checked.equivalent).toBe(true);
      expect(checked.translation.includes('(next (counting ')).toBe(true);
    }
  });
}
it('preserves a single assignment inside an Agda counting loop', () => {
  const source =
    'let n = 0; for (let i = 0; i < 4; i++) { n = n + i; } console.log(n);';
  const checked = checkEquivalence(translator, {
    source,
    from: 'javascript',
    to: 'agda',
  });
  expect(checked.equivalent).toBe(true);
  expect(checked.translation.includes('(assign v-n ')).toBe(true);
});

it('loads socket support for TCP operations and excludes unrelated names', () => {
  for (const [file, from, usesSockets] of [
    ['rosetta/18433.json', 'javascript', false],
    ['programs/objects-and-concurrency/sockets.py', 'python', true],
  ]) {
    const content = readFileSync(
      new URL(`../../examples/${file}`, import.meta.url),
      'utf8'
    );
    const source = from === 'javascript' ? JSON.parse(content).source : content;
    const checked = checkEquivalence(translator, { source, from, to: 'agda' });
    expect(checked.equivalent).toBe(true);
    expect(checked.translation.includes('Network.Socket')).toBe(usesSockets);
    if (usesSockets) {
      expect(() =>
        translator.toMeta(checked.translation.replace(network, ''), 'agda')
      ).toThrow();
    }
  }
});

for (const [id, before, after] of [
  [11947, '(divideI ', '(remainderI '],
  [5187, '(pos 2076)', '(pos 2077)'],
]) {
  it(`reads back computed divisors and grouped output for Rosetta ${id}`, () => {
    const { source } = JSON.parse(
      readFileSync(
        new URL(`../../examples/rosetta/${id}.json`, import.meta.url),
        'utf8'
      )
    );
    const options = { source, from: 'javascript', to: 'agda' };
    const checked = checkEquivalence(translator, options);
    expect(checked.equivalent).toBe(true);
    const translation = checked.translation.replace(before, after);
    expect(
      checkEquivalence(translator, { ...options, translation }).equivalent
    ).toBe(false);
  });
}

it('preserves direct procedure calls in single-action counting loops', () => {
  const source = `
    function ping() { console.log("ping"); }
    function pong() { console.log("pong"); }
    function first(n) { let i = 0; while (i < n) { ping(); i += 1; } }
    function second(n) { let i = 0; while (i < n) { pong(); i += 1; } }
    first(3); second(0); second(1);
  `;
  const checked = checkEquivalence(translator, {
    source,
    from: 'javascript',
    to: 'agda',
  });
  expect(checked.equivalent).toBe(true);
  expect(checked.translation.includes('(effect (f-ping))')).toBe(true);
  expect(checked.translation.includes('(effect (f-pong))')).toBe(true);
});

it('preserves integer array parameters with and without literals', () => {
  for (const [from, source] of [
    [
      'go',
      `package main
import "fmt"
func first(inputs []int) int {
    return inputs[0]
}
func main() {
    fmt.Println(4)
}
`,
    ],
    [
      'javascript',
      `function first(inputs) { return inputs[0]; }
       const values = [11, 3];
       console.log(first(values));
       console.log(first([3, 11]));`,
    ],
  ]) {
    const checked = checkEquivalence(translator, { source, from, to: 'agda' });
    expect(checked.equivalent).toBe(true);
    expect(checked.translation.includes('f-first : IO Ints → IO Int')).toBe(
      true
    );
    expect(checked.translation.includes('(indexOf (fetch v-inputs)')).toBe(
      true
    );
  }
});

it('separates a user main from the Agda runner and the escaped symbol', () => {
  const source =
    'function main(){ console.log(2); } function utid_6d_61_69_6e(){ console.log(3); } main(); utid_6d_61_69_6e();';
  const checked = checkEquivalence(translator, {
    source,
    from: 'javascript',
    to: 'agda',
  });
  expect(checked.equivalent).toBe(true);
  expect(checked.translation.includes('f-utid-6d-61-69-6e : IO')).toBe(true);
});
