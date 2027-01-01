import { readFileSync } from 'node:fs';
import { throws } from 'node:assert/strict';
import { termsOf } from '../src/meta/ontology.js';
import { meaningDifference } from '../src/meta/tree.js';
import { describe, expect, it } from 'test-anywhere';
import { createTranslator } from '../src/index.js';

const translator = createTranslator();

for (const target of [
  'ada',
  'fortran',
  'pascal',
  'vb',
  'cpp',
  'lua',
  'lua@5.1',
  'javascript@es5',
  'c',
  'objc',
]) {
  for (const fill of ['0.0', '3']) {
    it(`round trips a returned ${target} array initialized with ${fill}`, () => {
      const source = `function makeRow(n) { return new Array(n + 2).fill(${fill}); } const data = makeRow(5); console.log(data[0]);`;
      const expected = translator.toMeta(source, 'javascript');
      const written = translator.fromMeta(expected, target);
      if (target === 'fortran') {
        const element = fill === '0.0' ? 'real' : 'integer';
        expect(written).toContain(
          'recursive function make_row(n) result(make_row_result)'
        );
        expect(written).toContain(
          `${element}(8), allocatable, dimension(:) :: make_row_result`
        );
      }
      expect(
        meaningDifference(expected, translator.toMeta(written, target))
      ).toBeUndefined();
    });
  }
}

it('forwards a real C buffer and avoids array result name collisions', () => {
  const source =
    'function seed(utarrayresult1) { return new Array(utarrayresult1 + 1).fill(0.0); } function again(n) { return seed(n); } let data = again(3); data[0] = 2.5; data = again(4); console.log(data[0]);';
  const expected = translator.toMeta(source, 'javascript');
  const written = translator.fromMeta(expected, 'c');
  expect(written).toContain('utarrayresult2');
  expect(
    meaningDifference(expected, translator.toMeta(written, 'c'))
  ).toBeUndefined();
});

it('continues long Fortran literals without changing spaces or Unicode', () => {
  const text = " é😊 & it's ! ".repeat(48);
  const source = `console.log("${text}");`;
  const meta = translator.toMeta(source, 'javascript');
  const written = translator.fromMeta(meta, 'fortran');
  expect(written).toContain('&\n    &');
  for (const line of written.split('\n')) {
    expect(
      new globalThis.TextEncoder().encode(line).length
    ).toBeLessThanOrEqual(132);
  }
  expect(
    meaningDifference(meta, translator.toMeta(written, 'fortran'))
  ).toBeUndefined();
  const invalid =
    "program main\nprint *, 'first&\n second'\nend program main\n";
  expect(() => translator.toMeta(invalid, 'fortran')).toThrow();
});

it('wraps long Fortran arrays and conditions outside quoted text', () => {
  const values = Array(36).fill(`"a b'c"`).join(', ');
  const condition = Array.from({ length: 16 }, (_, i) => `n === ${i}`).join(
    ' || '
  );
  const source = `function pick(labels, n) { if (${condition}) { return labels[n]; } return "?"; } console.log(pick([${values}], 1));`;
  const meta = translator.toMeta(source, 'javascript');
  const written = translator.fromMeta(meta, 'fortran');
  for (const line of written.split('\n')) {
    expect(
      new globalThis.TextEncoder().encode(line).length
    ).toBeLessThanOrEqual(132);
  }
  expect(written).toContain("'a b''c'");
  expect(
    meaningDifference(meta, translator.toMeta(written, 'fortran'))
  ).toBeUndefined();
});

it('separates Objective-C argument collections from local text arrays', () => {
  const source =
    'const args = process.argv.slice(2); const labels=["A","B"];console.log(args[0]); console.log(labels[0]);';
  const meta = translator.toMeta(source, 'javascript');
  const written = translator.fromMeta(meta, 'objc');
  expect(written).toContain('[[args at:0] str]');
  expect(written).toContain('labels[0]');
  expect(
    meaningDifference(meta, translator.toMeta(written, 'objc'))
  ).toBeUndefined();
});

it('keeps Fortran text array results writable at different widths', () => {
  const source =
    'function make(n) { return new Array(n).fill("a"); } const words = make(2); words[0] = "longer"; console.log(words[0] + words[1]);';
  const expected = translator.toMeta(source, 'javascript');
  const written = translator.fromMeta(expected, 'fortran');
  expect(written).toContain("ut_fill_text(n, 'a')");
  for (const name of ['make_result', 'words']) {
    expect(written).toContain(
      `type(ut_key), allocatable, dimension(:) :: ${name}`
    );
  }
  expect(
    meaningDifference(expected, translator.toMeta(written, 'fortran'))
  ).toBeUndefined();
});

it('boxes filled Fortran text arrays before wider assignments', () => {
  const source =
    'function first(n) { const words = new Array(n).fill(""); words[0] = label("one"); return words[0]; } function label(s) { return s + "!"; } console.log(first(2));';
  const expected = translator.toMeta(source, 'javascript');
  const written = translator.fromMeta(expected, 'fortran');
  expect(written).toContain('type(ut_key), allocatable, dimension(:) :: words');
  expect(written).toContain("ut_make_key(label('one'))");
  expect(
    meaningDifference(expected, translator.toMeta(written, 'fortran'))
  ).toBeUndefined();
});

it('preserves empty and variable-width Fortran text arrays and nested output', () => {
  const source = `function pick(labels) {
  console.log(labels.length);
  if (labels.length > 0) { return labels[0]; }
  return "";
}
console.log(pick([]));
console.log(pick(["a  ", "longer"]));`;
  const expected = translator.toMeta(source, 'javascript');
  const written = translator.fromMeta(expected, 'fortran');
  expect(written).toContain('type(ut_key), dimension(:) :: labels');
  expect(written).toContain('call print_line(pick([ut_key ::]))');
  expect(written).toContain("ut_key('a  ')");
  expect(
    meaningDifference(expected, translator.toMeta(written, 'fortran'))
  ).toBeUndefined();
});

for (const target of ['objc', 'fortran']) {
  it(`round trips ${target} character arrays passed to a function`, () => {
    const source =
      'function pick(items, i) { return items[i]; } console.log(pick(["A", "B"], 1));';
    const meta = translator.toMeta(source, 'javascript');
    const written = translator.fromMeta(meta, target);
    expect(written).toContain(
      target === 'objc' ? '(const char *[])' : 'character(len=*), dimension(:)'
    );
    expect(
      meaningDifference(meta, translator.toMeta(written, target))
    ).toBeUndefined();
  });
}

for (const values of ['["a", "b"]', 'new Array(2).fill("")']) {
  it(`keeps Zig text array size and element type for ${values}`, () => {
    const source = `const labels = ${values}; console.log(labels.length); console.log(labels[0]);`;
    const expected = translator.toMeta(source, 'javascript');
    const written = translator.fromMeta(expected, 'zig');
    expect(written).toContain('[]const u8');
    expect(
      meaningDifference(expected, translator.toMeta(written, 'zig'))
    ).toBeUndefined();
  });
}

for (const source of [
  'const a = [1]; if (true) a.push(a[0] + 1); console.log(a[1]);',
  'const a = []; a.push(2.5); console.log(a[0]);',
  'const a = ["text"]; a.push("hello"); console.log(a[1]);',
  'const a = new Array(2).fill(0); a.push(7); console.log(a[2]);',
  'function make() { const a = []; a.push(3); return a; } const xs = make(); xs.push(7); console.log(xs[1]);',
]) {
  it(`round trips an owned Zig slice in ${source.slice(0, 40)}`, () => {
    const expected = translator.toMeta(source, 'javascript');
    const written = translator.fromMeta(expected, 'zig');
    expect(written).toContain('common_library.appendValue(');
    expect(written).toContain('defer common_library.releaseInput();');
    expect(
      meaningDifference(expected, translator.toMeta(written, 'zig'))
    ).toBeUndefined();
  });
}

it('does not resize an aliased Zig slice or raise a foreign append helper', () => {
  const source =
    'const a = [1]; const b = a; a.push(2); console.log(b.length);';
  expect(() =>
    translator.fromMeta(translator.toMeta(source, 'javascript'), 'zig')
  ).toThrow('array-growth');
  const foreign =
    'const common_library = @import("unrelated.zig");\npub fn main() void { var a = .{1}; a = common_library.appendValue(a, 2); }';
  expect(termsOf(translator.toMeta(foreign, 'zig')).has('array-growth')).toBe(
    false
  );
});

for (const [value, type] of [
  ['"hello"', 'String'],
  ['1.25', 'double'],
]) {
  it(`infers ${type} for an empty list from the appended element`, () => {
    const source = `const a = []; if (true) { a.push(${value}); } console.log(a[0]);`;
    const expected = translator.toMeta(source, 'javascript');
    const written = translator.fromMeta(expected, 'dart');
    expect(written).toContain(`List<${type}> a = []`);
    expect(
      meaningDifference(expected, translator.toMeta(written, 'dart'))
    ).toBeUndefined();
  });
}

for (const source of [
  'const a = [1]; if (true) a.push(2); console.log(a[1]);',
  'const a = new Array(2).fill(0); a.push(7); console.log(a[2]);',
  'function make() { const a = []; return a; } const xs = make(); xs.push(7); console.log(xs[0]);',
  'const a = [1]; const b = a; a.push(2); console.log(b.length);',
]) {
  it(`round trips Dart list growth in ${source.slice(0, 40)}`, () => {
    const expected = translator.toMeta(source, 'javascript');
    const written = translator.fromMeta(expected, 'dart');
    expect(written).toContain('.add(');
    if (source.includes('= []')) {
      expect(written).toContain('List<int> a = []');
    }
    if (source.includes('.fill(')) {
      expect(written).toContain('growable: true');
    }
    expect(
      meaningDifference(expected, translator.toMeta(written, 'dart'))
    ).toBeUndefined();
  });
}

it('keeps fixed lists, unknown receivers and other Dart calls distinct from append', () => {
  for (const source of [
    'void main() { final a = List.filled(2, 0); a.add(1); }',
    'void main() { final a = List.filled(2, 0, growable: false); a.add(1); }',
    'void main() { final a = [1]; a.add(2, 3); }',
    'void main() { final a = [1]; final b = a.add(2); }',
    'void main() { final a = getSet(); a.add(2); }',
    'void main() { events.add(2); }',
  ]) {
    expect(termsOf(translator.toMeta(source, 'dart')).has('array-growth')).toBe(
      false
    );
  }
});

for (const source of [
  'const a = [1]; a.push(2); console.log(a[1]);',
  'function make() { const a = []; return a; } const xs = make(); xs.push(7);',
  'const length = 2; const a = [3]; console.log(length + a.length);',
  'const dog = 1; const Dog = 2; const Δ = 3; console.log(dog + Dog + Δ);',
  'function compose(f, g) { return (x) => f(g(x)); } function inc(x) { return x + 1; } console.log(compose(inc, inc)(4));',
  'const data = [1]; for (const x of data) { console.log(x); } const x = 2; console.log(x);',
]) {
  it(`round trips Julia bindings in ${source.slice(0, 30)}`, () => {
    const expected = translator.toMeta(source, 'javascript');
    const written = translator.fromMeta(expected, 'julia');
    if (source.includes('.push(')) {
      expect(written).toContain('push!(');
    }
    expect(
      meaningDifference(expected, translator.toMeta(written, 'julia'))
    ).toBeUndefined();
  });
}

it('keeps shadowed, variadic and value-returning Julia calls distinct from append', () => {
  for (const source of [
    'a = [1]\npush!(a, 2, 3)',
    'a = [1]\nb = push!(a, 4)',
    'function push!(a, b)\n    return b\nend\na = [1]\npush!(a, 4)',
    'function run(push!)\n    a = [1]\n    push!(a, 4)\nend',
  ]) {
    expect(
      termsOf(translator.toMeta(source, 'julia')).has('array-growth')
    ).toBe(false);
  }
});

it('widens R sequence elements before integer products overflow', () => {
  for (const source of [
    'function powers(limit) { for (let k=1; k<limit; k++) { console.log(k*k*k*k*k); } } powers(250);',
    'for (let k=150; k<155; k++) { console.log(k*k*k*k*k); }',
  ]) {
    const written = translator.translate(source, 'javascript', 'r');
    expect(written).toContain(' in base::as.double(');
    const expected = translator.toMeta(source, 'javascript');
    expect(meaningDifference(expected, translator.toMeta(written, 'r'))).toBe(
      undefined
    );
  }
});

it('reads R vector growth only when append replaces the original vector', () => {
  for (const source of [
    'const data = [1]; for (const x of data) { console.log(x); } for (const y of data) { const x = y+1; console.log(x); }',
    'const values = [1]; values.push(7); console.log(values[1]);',
    'function make() { const a = []; a.push(2); return a; } const xs = make(); xs.push(7);',
    'const args = process.argv.slice(2); console.log(args[0]);',
  ]) {
    const expected = translator.toMeta(source, 'javascript');
    const written = translator.translate(source, 'javascript', 'r');
    expect(meaningDifference(expected, translator.toMeta(written, 'r'))).toBe(
      undefined
    );
  }
  for (const source of [
    'a <- c(1L)\nb <- append(a, 2L)',
    'a <- c(1L)\na <- append(a, 2L, 0L)',
    'append <- function(a, b) { return(a) }\na <- c(1L)\na <- append(a, 2L)',
  ]) {
    expect(termsOf(translator.toMeta(source, 'r')).has('array-growth')).toBe(
      false
    );
  }
});

it('reads PHP empty subscript stores as append in both editions', () => {
  for (const id of ['php', 'php@5']) {
    const prefix = '<?php $items = array(7); ';
    const append = translator.toMeta(`${prefix}$items[] = 1 + 2;`, id);
    const call = translator.toMeta(`${prefix}array_push($items, 1 + 2);`, id);
    expect(termsOf(append).has('array-growth')).toBe(true);
    expect(meaningDifference(call, append)).toBeUndefined();
    const store = translator.toMeta(`${prefix}$items[0] = 3;`, id);
    expect(termsOf(store).has('array-growth')).toBe(false);
    for (const bad of [
      'items[] = 3;',
      '$items[] += 3;',
      '$items[]++;',
      '$items[] = ;',
    ]) {
      expect(() => translator.toMeta(prefix + bad, id)).toThrow();
    }
  }
  expect(() => translator.toMeta('items[] = 1;', 'javascript')).toThrow();
});

it('distinguishes Lua table append from indexed insertion and shadowed calls', () => {
  for (const source of [
    'local a = {1}\ntable.insert(a, 1, 7)',
    'local table = {}\nlocal a = {1}\ntable.insert(a, 7)',
  ]) {
    expect(termsOf(translator.toMeta(source, 'lua')).has('array-growth')).toBe(
      false
    );
  }
});

it('reads Lua and R appends, closures, text fields, arguments and distinct names back', () => {
  for (const source of [
    'function series(n) { let total = 0; for (let i=0; i<n; i++){total+=i;}return total;}console.log(series(0));console.log(series(4));',
    'const table = []; table.push(7); console.log(table[0]);',
    'function compose(f, g) { return (x) => f(g(x)); } function inc(x) { return x + 1; } console.log(compose(inc, inc)(4));',
    'function format(n) { return `${n}`; } console.log(format(7));',
    'const dog = 1; const Dog = 2; const Δ = 3; console.log(dog + Dog + Δ);',
    'const args = process.argv.slice(2); console.log(args[0]);',
  ]) {
    const meta = translator.toMeta(source, 'javascript');
    for (const target of ['lua', 'lua@5.1', 'r']) {
      const written = translator.translate(source, 'javascript', target);
      if (target !== 'r' && source.includes('table.push')) {
        expect(written).toContain('table.insert(');
      }
      expect(meaningDifference(meta, translator.toMeta(written, target))).toBe(
        undefined
      );
    }
  }
});

describe('appending to a function result', () => {
  for (const [language, source] of [
    [
      'javascript',
      'function make() { const a = []; return a; } const xs = make(); xs.push(7);',
    ],
    [
      'python',
      'def make():\n    a = []\n    return a\nxs = make()\nxs.append(7)',
    ],
    [
      'elixir',
      'defmodule Main do\n  def make() do\n    a = []\n    a = List.insert_at(a, -1, 1)\n    a\n  end\n  def main() do\n    xs = make()\n    xs = List.insert_at(xs, -1, 7)\n  end\nend\nMain.main()\n',
    ],
    [
      'go',
      'func makeList() []int { return []int{1} }\nfunc main() { xs := makeList()\n xs = append(xs, 7) }',
    ],
    [
      'rust',
      'fn make() -> Vec<i64> { let a = vec![1]; return a; } fn main() { let mut xs = make(); xs.push(7); }',
    ],
    [
      'javascript',
      'import { readFileBytes } from "./common-library.mjs";\nconst xs = readFileBytes("bytes.bin"); xs.push(7);',
    ],
  ]) {
    it(`recognizes ${language} growth in ${source.slice(0, 15)}`, () => {
      const target = language === 'python' ? 'javascript' : 'python';
      expect(translator.translate(source, language, target)).toContain(
        language === 'python' ? 'xs.push(7)' : 'xs.append(7)'
      );
    });
  }
  for (const body of [
    'if (true) return [];',
    'return 1;',
    'if (true) return []; return 1;',
    'let a = []; a = 1; return a;',
    'let a = []; if (true) { let a = 1; return a; } return a;',
  ]) {
    it(`leaves an uncertain receiver unresolved for ${body}`, () => {
      expect(() =>
        translator.translate(
          `function make() { ${body} } const xs = make(); xs.push(7);`,
          'javascript',
          'python'
        )
      ).toThrow('does not support unknown-member');
    });
  }
});

it('copies a cloned Rust vector even if the target has reference semantics', () => {
  const source = `fn main() {
    let index = 0;
    let a = vec![5, 8];
    let mut b = a.clone();
    b[index] = 9;
    b.push(11);
    println!("{}", a[index]);
    println!("{}", b[index]);
  }`;
  const meta = translator.toMeta(source, 'rust');
  for (const to of ['python', 'go', 'javascript', 'rust']) {
    const output = translator.fromMeta(meta, to);
    expect(output).not.toContain('b = a;');
    expect(output).not.toContain('b = a\n');
    expect(
      meaningDifference(meta, translator.toMeta(output, to))
    ).toBeUndefined();
  }
  expect(meta.main.statements[2].value.kind).toBe('NewArray');
  expect(meta.main.statements[3].variable).not.toBe('index');
});

it('keeps cloned scalar strings as values', () => {
  const source =
    'fn main() { let s = String::from("a"); let b = s.clone(); println!("{}", b); }';
  expect(translator.translate(source, 'rust', 'python')).toContain('b = s');
  expect(JSON.stringify(translator.toMeta(source, 'rust'))).not.toContain(
    'rustClone'
  );
});

it('preserves empty, text and real vector storage without shadowing a local', () => {
  for (const [items, vector, type] of [
    ['', 'Vec<i64>', 'array'],
    ['String::from("Hi")', 'Vec<String>', 'array<text>'],
    ['1.5, 2.7', 'Vec<f64>', 'array<real>'],
  ]) {
    const source = `fn main() {
      let copyindex0 = 0;
      let a: ${vector} = vec![${items}];
      let b = a.clone();
      println!("{}", b.len());
      println!("{}", copyindex0);
    }`;
    const meta = translator.toMeta(source, 'rust');
    expect(meta.main.statements[2].value.type).toBe(type);
    expect(meta.main.statements[3].variable).not.toBe('copyindex0');
    for (const to of ['python', 'go', 'javascript', 'rust']) {
      const output = translator.fromMeta(meta, to);
      expect(
        meaningDifference(meta, translator.toMeta(output, to))
      ).toBeUndefined();
    }
  }
});

const dynamic =
  'function build(n) { const a = [7]; a.push(9); while (n > 0) { if (n % 2 === 0) a.push(n); n -= 1; } return a; } const b = build(12); b.push(0); console.log(b.length);';
it('grows owned C arrays while retaining the logical length', () => {
  const meta = translator.toMeta(dynamic, 'javascript');
  const output = translator.fromMeta(meta, 'c');
  expect(output).toContain('ut_heap_push(a, n)');
  expect(output).toContain('ut_heap_length(b)');
  for (const program of [output, output.replaceAll('\n', '\r\n')]) {
    expect(
      meaningDifference(meta, translator.toMeta(program, 'c'))
    ).toBeUndefined();
  }
  for (const [from, to] of [
    ['length(b)', 'size(b)'],
    ['push(a, n)', 'push(b, n)'],
    ['item->length++', 'item->length'],
  ]) {
    const edit = output.replace(from, to);
    expect(edit).not.toEqual(output);
    expect(() => translator.toMeta(edit, 'c')).toThrow();
  }
});
it('keeps aliases and reassigned arrays out of resizable storage', () => {
  for (const edit of ['const other = a;', 'a = [3];']) {
    const source = `let a = []; ${edit} if (true) a.push(2); console.log(a.length);`;
    expect(() => translator.translate(source, 'javascript', 'c')).toThrow(
      'array-growth'
    );
  }
});

it('uses the same array growth in programs and fragments with declared target refusals', () => {
  const sources = [
    [
      'javascript',
      'const values = [1, 2];\nconsole.log(values.length);\nvalues.push(3);',
      'values.push(3);',
    ],
    [
      'python',
      'values = [1, 2]\nprint(len(values))\nvalues.append(3)',
      'values.append(3)',
    ],
    [
      'rust',
      'fn main() { let mut values = vec![1, 2]; println!("{}", values.len()); values.push(3); }',
      'values.push(3);',
    ],
  ];
  for (const [language, program, fragment] of sources) {
    const member = fragment.split('(')[0];
    const meta = translator.toMeta(program, language);
    expect(termsOf(meta).has('array-growth')).toBe(true);
    const python = translator.translate(program, language, 'python');
    expect(python).toContain('values.append(3)');
    const rust = translator.translateFragment(fragment, language, 'rust');
    expect(rust).toContain('values.push(3);');
    expect(translator.unsupportedConcepts(program, language, 'c')).toEqual([]);
    expect(translator.translate(program, language, 'c')).toContain(
      'ut_heap_push(values, 3)'
    );
    expect(translator.unsupportedConcepts(program, language, 'nasm')).toEqual(
      []
    );
    const machine = translator.translate(program, language, 'nasm');
    expect(
      meaningDifference(meta, translator.toMeta(machine, 'nasm'))
    ).toBeUndefined();
    for (const target of ['c', 'nasm']) {
      expect(() =>
        translator.translateFragment(fragment, language, target)
      ).toThrow(`"${member}"`);
    }
  }
});

it('matches only Java resizes immediately followed by a write to the new slot', () => {
  for (const source of [
    dynamic,
    dynamic.replace('a.push(9)', 'a.push(3000000000)'),
  ]) {
    const meta = translator.toMeta(source, 'javascript');
    const output = translator.fromMeta(meta, 'java');
    expect(output).toContain('java.util.Arrays.copyOf(a, ');
    if (source !== dynamic) {
      expect(output).toContain('copyOf(a, Math.toIntExact(a.length + 1L))');
    }
    expect(
      meaningDifference(meta, translator.toMeta(output, 'java'))
    ).toBeUndefined();
    for (const fragment of ['a.length + 1', 'a.length - 1']) {
      const edit = output.replace(fragment, fragment.replace('1', '2'));
      expect(edit).not.toEqual(output);
      expect(
        meaningDifference(meta, translator.toMeta(edit, 'java'))
      ).not.toBeUndefined();
    }
  }
});

it('resizes text, real and integer arrays together without changing element types', () => {
  const source = `const labels = ["first", "🐝"];
    const weights = [1.5];
    const numbers = [7];
    if (labels.length === 2) {
      labels.push("São Paulo");
      weights.push(2.75);
      numbers.push(8);
    }
    console.log(labels[2]);
    console.log(weights[1]);
    console.log(numbers[1]);`;
  const meta = translator.toMeta(source, 'javascript');
  for (const to of ['c', 'objc', 'java']) {
    const output = translator.fromMeta(meta, to);
    expect(output).toContain(
      to !== 'java' ? 'ut_heap_strings(labels,' : 'copyOf(labels,'
    );
    expect(
      meaningDifference(meta, translator.toMeta(output, to))
    ).toBeUndefined();
    if (to !== 'java') {
      expect(() =>
        translator.toMeta(output.replace('sizeof(*(a))', 'sizeof(int)'), to)
      ).toThrow();
    }
  }
});

it('distinguishes array parameters from callbacks of the same name', () => {
  for (const source of [
    'function first(data) { return data[0]; } function twice(x) { return 2.0*x; } function run(data, x) { return data(x); } console.log(run(twice, first([1.5])));',
    'function first(data) { return data[0]; } function twice(x) { return 2.0*x; } function run(data, x) { return data(x); } const data = [1.5]; console.log(run(twice, first(data)));',
    'function first(data) { return data[0]; } console.log(first([1.5]));',
    'const a = [1]; const b = []; b.push(a[0]); b.push(5); console.log(b[0]);',
  ]) {
    const expected = translator.toMeta(source, 'javascript');
    for (const target of ['scala', 'scala@2.9', 'vb', 'ada']) {
      const output = translator.fromMeta(expected, target);
      expect(
        meaningDifference(expected, translator.toMeta(output, target))
      ).toBeUndefined();
    }
  }
});

it('allows iteration after growth but rejects appending during iteration', () => {
  const source =
    'const a = [1]; if (true) { a.push(2); } for (const x of a) { console.log(x); }';
  const expected = translator.toMeta(source, 'javascript');
  const during = source.replace(
    'console.log(x);',
    'if (x === 1) { a.push(3); }'
  );
  for (const target of [
    'scala',
    'scala@2.9',
    'kotlin',
    'csharp',
    'java',
    'groovy',
  ]) {
    const output = translator.fromMeta(expected, target);
    expect(
      meaningDifference(expected, translator.toMeta(output, target))
    ).toBeUndefined();
    expect(() => translator.translate(during, 'javascript', target)).toThrow(
      'array-growth'
    );
  }
});

it('matches only owned arrays rebound to the linked append result', () => {
  const sources = [
    dynamic,
    'const labels = ["first"]; const numbers = [1.5]; if (true) { labels.push("🐝"); numbers.push(2.75); } console.log(labels[1]); console.log(numbers[1]);',
  ];
  for (const to of [
    'csharp',
    'csharp@5',
    'vb',
    'scala',
    'scala@2.9',
    'kotlin',
    'groovy',
    'java@1.4',
    'java@5',
  ]) {
    for (const source of sources) {
      const meta = translator.toMeta(source, 'javascript');
      const output = translator.fromMeta(meta, to);
      expect(output).toMatch(/appendValue\(/iu);
      expect(
        meaningDifference(meta, translator.toMeta(output, to))
      ).toBeUndefined();
      const changed = output.replace(/(appendValue\()\w+,/iu, '$1other,');
      expect(changed).not.toEqual(output);
      expect(
        meaningDifference(meta, translator.toMeta(changed, to))
      ).not.toBeUndefined();
    }
    expect(() =>
      translator.translate(
        'const a = [1]; const b = a; if (true) a.push(2); console.log(b.length);',
        'javascript',
        to
      )
    ).toThrow('array-growth');
  }
});

it('keeps user-defined Kotlin append functions as calls', () => {
  const program =
    'fun utAppendValue(xs: IntArray, item: Int): IntArray { return xs }\nfun main() { var a = intArrayOf(1)\n a = utAppendValue(a, 2)\n println(a.size) }';
  expect(
    termsOf(translator.toMeta(program, 'kotlin')).has('array-growth')
  ).toBe(false);
});

it('grows only owned D arrays with a singleton concatenation', () => {
  for (const source of [
    dynamic,
    'const a = [1, 2]; if (true) a.push(a[0] + a[1]); console.log(a[2]);',
    'const labels = ["first"]; const numbers = [1.5]; if (true) { labels.push("🐝"); numbers.push(2.75); } console.log(labels[1]); console.log(numbers[1]);',
  ]) {
    const meta = translator.toMeta(source, 'javascript');
    const output = translator.fromMeta(meta, 'd');
    expect(output).toContain(' ~= [');
    expect(
      meaningDifference(meta, translator.toMeta(output, 'd'))
    ).toBeUndefined();
    expect(() =>
      translator.toMeta(output.replace('~= [', '~= [0, '), 'd')
    ).toThrow();
  }
  for (const body of ['long[] a = [1]; auto b = a;', 'long a = 0;']) {
    expect(() =>
      translator.toMeta(`void main() { ${body} a ~= [2]; }`, 'd')
    ).toThrow();
  }
  expect(() =>
    translator.translate(
      'const a = [1]; const b = a; if (true) a.push(2); console.log(b.length);',
      'javascript',
      'd'
    )
  ).toThrow('array-growth');
});

it('appends only at the end of owned Pascal arrays', () => {
  for (const source of [
    dynamic,
    'const a = [1, 2]; a.push(a[0] + a[1]); a.push(a[2]); console.log(a[3]);',
    'const labels = ["first"]; const numbers = [1.5]; if (true) { labels.push("🐝"); numbers.push(2.75); } console.log(labels[1]); console.log(numbers[1]);',
  ]) {
    const meta = translator.toMeta(source, 'javascript');
    const output = translator.fromMeta(meta, 'pascal');
    expect(output).toContain('System.Insert(');
    expect(
      meaningDifference(meta, translator.toMeta(output, 'pascal'))
    ).toBeUndefined();
    const changed = output.replace(/System\.Length\(\w+\)/u, '0');
    expect(changed).not.toEqual(output);
    expect(
      meaningDifference(meta, translator.toMeta(changed, 'pascal'))
    ).not.toBeUndefined();
  }
  expect(() =>
    translator.translate(
      'const a = [1]; const b = a; a.push(2); console.log(b.length);',
      'javascript',
      'pascal'
    )
  ).toThrow('array-growth');
});

it('grows owned Ada arrays and preserves indexed reads, writes and function results', () => {
  for (const source of [
    dynamic,
    'const a = [1, 2]; a.push(a[0] + a[1]); a[2] = 4; a.push(a[2]); console.log(a[3]);',
    'const labels = ["first"]; const numbers = [1.5]; if (true) { labels.push("🐝"); numbers.push(2.75); } console.log(labels[1]); console.log(numbers[1]);',
  ]) {
    const meta = translator.toMeta(source, 'javascript');
    const output = translator.fromMeta(meta, 'ada');
    expect(output).toContain('new Common_Library.Growing_Arrays');
    expect(output).toContain('.Push (');
    if (source.includes('labels')) {
      expect(output).toContain('use Ada.Strings.Unbounded;');
    }
    expect(
      meaningDifference(meta, translator.toMeta(output, 'ada'))
    ).toBeUndefined();
    const changed = output.replace(
      'Common_Library.Growing_Arrays',
      'Other.Growing_Arrays'
    );
    expect(() => translator.toMeta(changed, 'ada')).toThrow();
  }
  expect(() =>
    translator.translate(
      'const a = [1]; const b = a; a.push(2); console.log(b.length);',
      'javascript',
      'ada'
    )
  ).toThrow('array-growth');
});

it('initializes returned D arrays before the caller reads them', () => {
  for (const fill of ['0.0', '1.5', '7']) {
    const source = `function fresh(n) { return new Array(n).fill(${fill}); }
const values = fresh(4);
console.log(values[0]);`;
    const written = translator.translate(source, 'javascript', 'd');
    expect(written).toContain(`] = ${fill};`);
    expect(
      meaningDifference(
        translator.toMeta(source, 'javascript'),
        translator.toMeta(written, 'd')
      )
    ).toBe(undefined);
  }
});

it('allocates D text and real arrays with the requested initial values', () => {
  for (const fill of ['""', '"ab"', '0.0', '1.5']) {
    const source = `const data = new Array(3).fill(${fill});\nconsole.log(data[0]);`;
    const meta = translator.toMeta(source, 'javascript');
    const written = translator.translate(source, 'javascript', 'd');
    if (fill.startsWith('"')) {
      expect(written).toContain('new string[3]');
    } else {
      expect(written).toContain('new double[3]');
      // D initializes floating-point elements to NaN.
      expect(written).toContain(`] = ${fill};`);
    }
    expect(meaningDifference(meta, translator.toMeta(written, 'd'))).toBe(
      undefined
    );
  }
});

describe('independent rectangular rows', () => {
  const declaration =
    'const cells = Array.from({ length: rows }, () => new Array(cols).fill(0));';
  const prefix = 'const rows = 3; let cols = 4; const utstride = 7;';
  it('captures the original stride without shadowing a user binding', () => {
    const source = `${prefix} ${declaration} cols = 1; cells[2][3] = utstride; console.log(cells[2][3]);`;
    const flat = `${prefix} const utstride1 = cols; const cells = new Array(rows * utstride1).fill(0); cols = 1; cells[2 * utstride1 + 3] = utstride; console.log(cells[2 * utstride1 + 3]);`;
    const meta = translator.toMeta(source, 'javascript');
    expect(
      meaningDifference(meta, translator.toMeta(flat, 'javascript'))
    ).toBeUndefined();
    const written = translator.fromMeta(meta, 'go');
    expect(
      meaningDifference(meta, translator.toMeta(written, 'go'))
    ).toBeUndefined();
  });

  for (const use of [
    'const row = cells[0];',
    'cells[0] = [1];',
    'console.log(cells.length);',
    'cells[0][0][0] = 1;',
    'cells[0][index()] = 2;',
    'console.log(`${cells[0]}`);',
  ]) {
    it(`rejects unverified rectangular use ${use}`, () => {
      expect(() =>
        translator.toMeta(`${prefix} ${declaration} ${use}`, 'javascript')
      ).toThrow(/rectangular/u);
    });
  }

  it('does not silently move a column into the next row', () => {
    const source =
      'const cells = Array.from({ length: 3 }, () => new Array(4).fill(0)); console.log(cells[0][4]);';
    expect(() => translator.toMeta(source, 'javascript')).toThrow();
  });

  it('rejects repeated rows that would share their storage', () => {
    const source =
      'cells = [[0] * 4 for i in range(3)] * 2\nprint(cells[0][1])';
    expect(() => translator.toMeta(source, 'python')).toThrow();
  });

  it('refuses a Python comprehension that shadows its own column count', () => {
    expect(() =>
      translator.toMeta(
        'n = 4\nitems = [[0] * n for n in range(n)]\nprint(items[0][1])',
        'python'
      )
    ).toThrow();
  });
});

it('evaluates a destructured return once without capturing source variables', () => {
  const source = `function swapped(a, b) {
  console.log(a);
  return [b, a];
}
const utpair1 = 7;
const [first, second] = swapped(utpair1, 4);
console.log(first);
console.log(second);`;
  const flat = `function swapped(a, b) {
  console.log(a);
  return [b, a];
}
const utpair1 = 7;
const utpair1Guard1 = swapped(utpair1, 4);
const first = utpair1Guard1[0];
const second = utpair1Guard1[1];
console.log(first);
console.log(second);`;
  const meta = translator.toMeta(source, 'javascript');
  expect(
    meaningDifference(meta, translator.toMeta(flat, 'javascript'))
  ).toBeUndefined();
  for (const change of [
    source.replace('[b, a]', '[b]'),
    source.replace('[first, second]', '[first, first]'),
    source.replace('utpair1, 4', 'utpair1'),
  ]) {
    expect(() => translator.toMeta(change, 'javascript')).toThrow();
  }
});

it('preserves triple results across typed calls and rejects tuple escapes', () => {
  const go = `package main
import "fmt"
func split(n int) (int, int, int) {
    return n - 1, n, n + 1
}
func main() {
    a, b, c := split(4)
    fmt.Println(a + b + c)
}`;
  const rust = `fn split(n: i64) -> (i64, i64, i64) {
    return (n - 1, n, n + 1);
}
fn main() {
    let (a, b, c) = split(4);
    println!("{}", a + b + c);
}`;
  expect(translator.translate(go, 'go', 'rust')).toContain('-> Vec<i64>');
  expect(translator.translate(rust, 'rust', 'go')).toContain(') []int');
  expect(() =>
    translator.toMeta(go.replace('a, b, c :=', 'a, b :='), 'go')
  ).toThrow(/multiple result/u);
  expect(() =>
    translator.toMeta(rust.replace('let (a, b, c)', 'let triple'), 'rust')
  ).toThrow(/multiple result/u);
});

it('evaluates integer-returning Fortran calls before opening the output record', () => {
  const source =
    'function show(n) { console.log(n); return n + 1; } console.log(show(3));';
  const meta = translator.toMeta(source, 'javascript');
  const written = translator.fromMeta(meta, 'fortran');
  expect(written).toContain('call print_line(show(3_8))');
  expect(
    meaningDifference(meta, translator.toMeta(written, 'fortran'))
  ).toBeUndefined();
});

it('uses writable integer arrays and checks bounds before accessing subscripts in Fortran', () => {
  const source = `function increment(items) {
  let i = 0;
  while (i < items.length && (i === 0 || items[i] > 0)) {
    items[i] = items[i] + 1;
    i = i + 1;
  }
  if (i === items.length || items[i] < 0) { return i; }
  return 0;
}
console.log(increment([]));
console.log(increment([-3, 2]));
if (increment([-1, 2]) > 0) { console.log(1); }`;
  const expected = translator.toMeta(source, 'javascript');
  const written = translator.fromMeta(expected, 'fortran');
  expect(written).toContain('integer(8) :: ut_actual1(0)');
  expect(written).toContain('ut_actual1 = [-3_8, 2_8]');
  expect(written).toContain('increment([-1_8, 2_8])');
  expect(written).toContain('if (.not. ut_guard) exit');
  expect(written).toContain('if (ut_guard .eqv. .false.) then');
  expect(
    meaningDifference(expected, translator.toMeta(written, 'fortran'))
  ).toBeUndefined();
  expect(() =>
    translator.toMeta(
      written.replace('ut_actual1(2)', 'ut_actual1(3)'),
      'fortran'
    )
  ).toThrow();
});

it('round trips Bash array growth and rejects unsafe word splitting or unknown bindings', () => {
  for (const source of [
    'const vals=[1,2]; let j=7; if(j>1) vals.push(j+1); console.log(vals[2]);',
    'const vals=[1]; let j=7; if(j>1) vals[0]=j; else vals.push(j); console.log(vals[0]);',
    'const vals=["seed"]; vals.push("two words"); console.log(vals[1]);',
  ]) {
    const expected = translator.toMeta(source, 'javascript');
    const output = translator.fromMeta(expected, 'bash');
    expect(output).toContain('vals+=(');
    expect(
      meaningDifference(expected, translator.toMeta(output, 'bash'))
    ).toBeUndefined();
  }
  for (const bad of [
    'v+=(3)',
    'v=1\nv+=(3)',
    'v[0]=1\nv+=(3)',
    'v=(1)\nv+=(2 3)',
    'v=(1)\nv+=($x)',
    'v=(1)\nv+=((3))',
  ]) {
    expect(() => translator.toMeta(bad, 'bash')).toThrow();
  }
});

for (const target of ['objc', 'fortran', 'matlab', 'gml']) {
  it(`recovers bounded growth on ${target} only when the exact capacity is known`, () => {
    for (const source of [
      'const vals=[]; vals.push(5); vals.push(9); console.log(vals[1]);',
      'const vals=[2,3]; for(let i=0;i<3;i+=1) { vals.push(vals[i]+1); } console.log(vals[4]);',
    ]) {
      const meta = translator.toMeta(source, 'javascript');
      const output = translator.fromMeta(meta, target);
      expect(output).toContain('ut_used_vals');
      expect(
        meaningDifference(meta, translator.toMeta(output, target))
      ).toBeUndefined();
      const changed = output.replaceAll('ut_used_vals', 'unrelated');
      expect(
        termsOf(translator.toMeta(changed, target)).has('array-growth')
      ).toBe(false);
    }
    const observed =
      'const vals=[2]; vals.push(3); console.log(vals.length); vals.push(4);';
    const written = translator.translate(observed, 'javascript', target);
    if (target === 'objc') {
      expect(written).toContain('ut_heap_length(vals)');
    }
    expect(written.includes('ut_used_vals')).toBe(false);
    expect(
      meaningDifference(
        translator.toMeta(observed, 'javascript'),
        translator.toMeta(written, target)
      )
    ).toBeUndefined();
  });
}

for (const target of ['fortran', 'gml', 'lean', 'matlab']) {
  it(`round trips conditional local appends in ${target} and refuses aliases`, () => {
    for (const source of [
      'const a = [7]; let i = 2; while (i < 6) { if (i > 3) a.push(i); i+=1; } console.log(a.length);',
      'let a=[]; if (true) a.push(2); console.log(a.length);',
    ]) {
      const expected = translator.toMeta(source, 'javascript');
      const output = translator.fromMeta(expected, target);
      expect(
        meaningDifference(expected, translator.toMeta(output, target))
      ).toBeUndefined();
    }
    const alias =
      'let a=[]; const other = a; if (true) a.push(2); console.log(a.length);';
    expect(() => translator.translate(alias, 'javascript', target)).toThrow(
      'array-growth'
    );
  });
}

it('uses unpadded strings for Fortran appends even with a fixed-width initializer', () => {
  const source =
    'const words = ["a"]; let next = "two words "; if (words.length > 0) words.push(next); console.log(words[1]);';
  const expected = translator.toMeta(source, 'javascript');
  const output = translator.fromMeta(expected, 'fortran');
  expect(output).toContain('call ut_append_text(words, next)');
  expect(
    meaningDifference(expected, translator.toMeta(output, 'fortran'))
  ).toBeUndefined();
  const wrong = output.replace('type(ut_key)', 'character(len=1)');
  expect(() => translator.toMeta(wrong, 'fortran')).toThrow(
    /Expected a ut_key array/u
  );
  expect(() =>
    translator.toMeta(
      output.replace('ut_append_text(words, next)', 'ut_append_text(words)'),
      'fortran'
    )
  ).toThrow();
});

it('proves integer operands of a Fortran array constructor from their declarations', () => {
  const source =
    'const data = [2]; const out = []; let sign = 0 - 1; if (sign < 0) out.push(sign * data[0]); console.log(out.length);';
  const expected = translator.toMeta(source, 'javascript');
  const output = translator.fromMeta(expected, 'fortran');
  expect(
    meaningDifference(expected, translator.toMeta(output, 'fortran'))
  ).toBeUndefined();
  expect(() =>
    translator.toMeta(
      output.replace('integer(8) :: sign', 'real(8) :: sign'),
      'fortran'
    )
  ).toThrow(/Expected an integer array and scalar/u);
});

it('checks the signature of a later Fortran function used in an append', () => {
  const source =
    'const out = []; let x = 0 - 7; if (x < 0) out.push(48 + Math.floor(x / 2)); console.log(out[0]);';
  const expected = translator.toMeta(source, 'javascript');
  const output = translator.fromMeta(expected, 'fortran');
  expect(
    meaningDifference(expected, translator.toMeta(output, 'fortran'))
  ).toBeUndefined();
  for (const changed of [
    output.replace('recursive integer(8)', 'recursive real(8)'),
    output.replace('integer(8), value :: first', 'real(8), value :: first'),
    output.replace('x, 2_8', 'x'),
    output.replace('ut_integer_floor_divide(x', 'missing(x'),
  ]) {
    expect(() => translator.toMeta(changed, 'fortran')).toThrow(
      /Expected an integer array and scalar/u
    );
  }
});

it('recognizes growth of a fresh array returned by a function', () => {
  const input = `function clone(data) {
  const part = [];
  for (let i = 0; i < data.length; i++) part.push(data[i]);
  return part;
}
const copy = clone([4, 5]);
copy.push(7);
console.log(copy[2]);`;
  const expected = translator.toMeta(input, 'javascript');
  for (const target of ['bash', 'matlab', 'gml', 'fortran']) {
    const output = translator.fromMeta(expected, target);
    if (target === 'bash') {
      const scalar = output.replace('copy=("${REPLY[@]}")', 'copy=$REPLY');
      expect(() => translator.toMeta(scalar, target)).toThrow(
        /Expected Bash array binding/u
      );
    }
    expect(
      meaningDifference(expected, translator.toMeta(output, target))
    ).toBeUndefined();
  }
});

it('recovers machine buffers only when capacity and ownership are intact', () => {
  const source =
    'let utsize1=2; let a=[7]; while (utsize1 < 24) { if(utsize1>3) a.push(utsize1); utsize1+=1; } console.log(a.length); console.log(a[1]);';
  const text = translator.translate(source, 'javascript', 'wat');
  expect(text).toContain('$utsize2');
  const changed = text.replace(
    'i64.const 2\n    i64.mul',
    'i64.const 0\n    i64.mul'
  );
  expect(changed).not.toEqual(text);
  expect(termsOf(translator.toMeta(text, 'wat')).has('array-growth')).toBe(
    true
  );
  expect(termsOf(translator.toMeta(changed, 'wat')).has('array-growth')).toBe(
    false
  );
  for (const inserted of ['const other = a;', 'a=[5];']) {
    const alias = source.replace('while', `${inserted} while`);
    expect(() => translator.translate(alias, 'javascript', 'wat')).toThrow(
      'array-growth'
    );
  }
});

it('preserves MATLAB text cell vectors, filled cells and one-based writes', () => {
  for (const [initial, written] of [
    ['["short", "longer"]', "{'short', 'longer'}"],
    ['new Array(2).fill("blank")', "repmat({'blank'}, 1, 2)"],
  ]) {
    const source = `const labels = ${initial}; labels[1] = "β"; console.log(labels[1]);`;
    const meta = translator.toMeta(source, 'javascript');
    const code = translator.fromMeta(meta, 'matlab');
    expect(code).toContain(written);
    expect(code).toContain("labels{2} = 'β';");
    expect(
      meaningDifference(meta, translator.toMeta(code, 'matlab'))
    ).toBeUndefined();
  }
});

it('distinguishes cell and real appends in MATLAB', () => {
  for (const [item, store] of [
    ['"word"', "data{numel(data) + 1} = 'word';"],
    ['1.5', 'data(numel(data) + 1) = 1.5;'],
  ]) {
    const source = `const data = [${item}]; data.push(${item}); console.log(data[1]);`;
    const meta = translator.toMeta(source, 'javascript');
    const code = translator.fromMeta(meta, 'matlab');
    expect(code).toContain(store);
    expect(
      meaningDifference(meta, translator.toMeta(code, 'matlab'))
    ).toBeUndefined();
  }
  for (const cells of ["{'a', 3}", "{{'nested'}}", "{'a'; 'b'}"]) {
    expect(() => translator.toMeta(`a = ${cells};`, 'matlab')).toThrow();
  }
});

it('reads MATLAB array parameters from literal and named arguments', () => {
  const source = `1;
function result = sample(values)
  result = values(1) + numel(values);
  return;
end
data = [3, 4];
fprintf('%d\\n', sample(data));
fprintf('%d\\n', sample([5, 6]));
`;
  const expected = `function sample(values) { return values[0] + values.length; }
const data = [3, 4];
console.log(sample(data));
console.log(sample([5, 6]));`;
  expect(
    meaningDifference(
      translator.toMeta(source, 'matlab'),
      translator.toMeta(expected, 'javascript')
    )
  ).toBeUndefined();
});

it('preserves a Kotlin string array initializer and its element type', () => {
  const source =
    'const labels = new Array(3).fill("ready"); console.log(labels[1]);';
  const expected = translator.toMeta(source, 'javascript');
  const written = translator.fromMeta(expected, 'kotlin');
  expect(written).toContain('Array<String>(3) { "ready" }');
  expect(
    meaningDifference(expected, translator.toMeta(written, 'kotlin'))
  ).toBeUndefined();
  for (const value of ['it', '1', 'next()']) {
    expect(() =>
      translator.toMeta(`val labels = Array<String>(3) { ${value} }`, 'kotlin')
    ).toThrow();
  }
});

for (const [source, append] of [
  [
    'const words = ["a  "]; let next = "longer"; if (next.length > 0) { words.push(next); } console.log(words[1]);',
    'call ut_append_text(words, next)',
  ],
  [
    'const data = new Array(0).fill(0); let divisor = 3; if (divisor > 0) { data.push(7 % divisor); } console.log(data.length);',
    'data = [integer(8) :: data, mod(7_8, divisor)]',
  ],
]) {
  it(`round trips an owned Fortran append ${append}`, () => {
    const meta = translator.toMeta(source, 'javascript');
    const written = translator.fromMeta(meta, 'fortran');
    expect(written).toContain(append);
    expect(
      meaningDifference(meta, translator.toMeta(written, 'fortran'))
    ).toBeUndefined();
    const invalid = written.replace(
      append,
      append.startsWith('call')
        ? 'other = [ut_key :: words, ut_key(next)]'
        : append.replace(/^\w+/u, 'other')
    );
    expect(() => translator.toMeta(invalid, 'fortran')).toThrow(
      /owned local array/u
    );
  });
}

it('trims spare machine storage at both returns and byte writes', () => {
  const source = `import { writeFileBytes } from "./common-library.mjs";
function build(n) {
  const bytes = [];
  bytes.push(n);
  bytes.push(n+1);
  return bytes;
}
const out = build(4);
out.push(out[0]);
out[1] = 8;
writeFileBytes("file", out);`;
  const meta = translator.toMeta(source, 'javascript');
  for (const target of ['wat', 'nasm', 'gas', 'arm64', 'cil', 'jvm', 'llvm']) {
    const output = translator.fromMeta(meta, target);
    expect(
      meaningDifference(meta, translator.toMeta(output, target))
    ).toBeUndefined();
  }
  const text = translator.fromMeta(meta, 'wat');
  const changed = text.replaceAll(
    'i64.load\n    i64.ge_s',
    'i64.load\n    i64.gt_s'
  );
  expect(changed).not.toEqual(text);
  expect(termsOf(translator.toMeta(changed, 'wat')).has('array-growth')).toBe(
    false
  );
  const alias =
    'function borrow(a) { return a; } const orig=[1]; const out=borrow(orig); out.push(2); console.log(orig.length);';
  // A borrowed result has no inferred array type. Its push stays a member call.
  throws(
    () => translator.translate(alias, 'javascript', 'wat'),
    /unknown-member.*out\.push/u
  );
  // An owned result is typed, but its backing storage escapes before the push.
  const shared =
    'function make() { const a=[1]; return a; } const out=make(); const copy=out; out.push(2); console.log(copy.length);';
  throws(
    () => translator.translate(shared, 'javascript', 'wat'),
    /array-growth.*out\.push/u
  );
});

it('initializes spare text slots with valid handles on every machine allocation', () => {
  const source = `import { readLine } from "./common-library.mjs";
const words = [""];
words.push("β");
words.push(readLine());
console.log(words[1]);
console.log(words[2]);`;
  const meta = translator.toMeta(source, 'javascript');
  for (const target of ['wat', 'nasm', 'gas', 'arm64', 'cil', 'jvm', 'llvm']) {
    const output = translator.fromMeta(meta, target);
    if (target === 'wat') {
      expect(
        output.split('call $ut.text_value\n    call $new_array').length - 1
      ).toBe(3);
    }
    expect(
      meaningDifference(meta, translator.toMeta(output, target))
    ).toBeUndefined();
  }
});

it('trims the final array argument before encoding a PPM image', () => {
  const task = JSON.parse(
    readFileSync(
      new URL('../../examples/rosetta/1548.json', import.meta.url),
      'utf8'
    )
  );
  for (const [from, source] of [
    ['javascript', task.source],
    ['rust', task.sources.rust],
  ]) {
    const input = translator.toMeta(source, from);
    for (const target of [
      'wat',
      'nasm',
      'gas',
      'arm64',
      'cil',
      'jvm',
      'llvm',
      'fortran',
    ]) {
      const output = translator.translate(source, from, target);
      expect(
        meaningDifference(input, translator.toMeta(output, target))
      ).toBeUndefined();
    }
  }
  for (const change of ['raster.push(0);', 'console.log(raster.length);']) {
    throws(
      () => translator.translate(task.source + change, 'javascript', 'wat'),
      /array-growth.*raster/u
    );
  }
});

it('keeps independent machine buffers and parameters local to each procedure', () => {
  const source =
    'function build(n) { const buffer = []; while(n > 0) { buffer.push(n); n -= 1; } return buffer; } function size(buffer) { return buffer.length; } const buffer = build(3); let k = 4; while (k > 0) { buffer.push(k); k -= 1; } const count = size(buffer); console.log(count);';
  const input = translator.toMeta(source, 'javascript');
  for (const target of ['llvm', 'wat']) {
    const output = translator.translate(source, 'javascript', target);
    expect(
      meaningDifference(input, translator.toMeta(output, target))
    ).toBeUndefined();
  }
});

it('reads the current Lean or Bash array while computing the next appended value', () => {
  const source =
    'const a = [1, 1]; for (let i = 1; i < 4; i++) { a.push(a[i-1] + a[i]); a.push(a[i]); } console.log(a[4]);';
  const expected = translator.toMeta(source, 'javascript');
  for (const [target, append] of [
    ['lean', 'Array.push'],
    ['bash', 'a+=('],
  ]) {
    const output = translator.fromMeta(expected, target);
    expect(output).toContain(append);
    expect(
      meaningDifference(expected, translator.toMeta(output, target))
    ).toBeUndefined();
  }
});

it('trims a growing machine array before its final call and rejects early transfers', () => {
  const setup = `function display(...values) { console.log(values.length); }
const squares = [];
let n = 1;
while (n <= 5) { squares.push(n * n); n++; }
`;
  const program = `${setup}display(...squares);`;
  const original = translator.toMeta(program, 'javascript');
  for (const to of ['wat', 'nasm', 'gas', 'arm64', 'cil', 'jvm', 'llvm']) {
    const text = translator.fromMeta(original, to);
    expect(
      meaningDifference(original, translator.toMeta(text, to))
    ).toBeUndefined();
  }
  for (const extra of [
    'squares.push(9);',
    'display(...squares);',
    'console.log(squares.length);',
  ]) {
    throws(
      () => translator.translate(program + extra, 'javascript', 'wat'),
      /array-growth/u
    );
  }
});

for (const [target, allocation] of [
  ['csharp', 'new string[3]'],
  ['csharp@5', 'new string[3]'],
  ['swift', '[String](repeating:'],
  ['swift@1', '[String](count:'],
  ['vb', 'Dim words(2) As String'],
]) {
  it(`allocates and fills text slots as strings in ${target}`, () => {
    for (const initial of ['""', '"empty"']) {
      const source = `const words = new Array(3).fill(${initial}); words[0] = "red"; console.log(words[1]);`;
      const expected = translator.toMeta(source, 'javascript');
      const written = translator.fromMeta(expected, target);
      expect(written).toContain(allocation);
      expect(written).toContain(initial);
      expect(
        meaningDifference(expected, translator.toMeta(written, target))
      ).toBeUndefined();
    }
  });
}

for (const target of ['swift', 'swift@1', 'nim']) {
  it(`allows writes to text arrays returned by functions in ${target}`, () => {
    const source = `function make(n) { return new Array(n).fill("a"); }
      const words = make(2);
      const original = make(2);
      words[0] = "longer";
      console.log(words[0] + original[1]);`;
    const expected = translator.toMeta(source, 'javascript');
    const written = translator.fromMeta(expected, target);
    expect(written).toContain('var words = make(2)');
    expect(written).toContain('let original = make(2)');
    expect(
      meaningDifference(expected, translator.toMeta(written, target))
    ).toBeUndefined();
  });
}
