// JavaScript and TypeScript functions without the `function` keyword:
// arrow functions assigned to a constant and the static methods of a class.
// The Rust twin is rust/tests/arrow_functions.rs.
import { describe, expect, it } from 'test-anywhere';
import { readdirSync, readFileSync } from 'node:fs';

import { checkEquivalence, createTranslator } from '../../js/src/index.js';
import { createGrammarTranslator } from '../src/translator.js';
import { machineTargetIds } from '../src/formal/machine-targets.js';
import { meaningDifference, walk } from '../src/meta/tree.js';

const translator = createTranslator();

describe('arrow functions', () => {
  it('reads expression and block bodies, with or without parentheses', () => {
    const source =
      'const add = (a, b) => a + b;\nconst twice = n => {\n  return n * 2;\n};\nconsole.log(add(2, twice(3)));\n';
    expect(translator.translate(source, 'javascript', 'python')).toBe(
      'def add(a, b):\n    return a + b\ndef twice(n):\n    return n * 2\nprint(add(2, twice(3)))\n'
    );
  });

  it('keeps the TypeScript parameter and return types', () => {
    const source =
      'const add = (a: number, b: number): number => a + b;\nconsole.log(add(2, 3));\n';
    expect(translator.translate(source, 'typescript', 'rust')).toBe(
      'fn add(a: i64, b: i64) -> i64 {\n    return a + b;\n}\n\nfn main() {\n    println!("{}", add(2, 3));\n}\n'
    );
  });

  it('leaves a constant that holds a value a variable', () => {
    expect(
      translator.translate('const total = (2 + 3);\n', 'javascript', 'python')
    ).toBe('total = 2 + 3\n');
  });
});

describe('static methods', () => {
  it('reads a JavaScript class of static methods as functions', () => {
    const source =
      'class Program {\n  static square(n) {\n    return n * n;\n  }\n}\nconsole.log(Program.square(3));\n';
    expect(translator.translate(source, 'javascript', 'python')).toBe(
      'def square(n):\n    return n * n\nprint(square(3))\n'
    );
  });

  it('calls a function of the program by its own name', () => {
    const source =
      'public class Program {\n    static int square(int n) {\n        return n * n;\n    }\n\n    public static void main(String[] args) {\n        System.out.println(Program.square(3));\n    }\n}\n';
    expect(translator.translate(source, 'java', 'csharp')).toContain(
      'System.Console.WriteLine(Square(3));'
    );
  });
});

it('distinguishes Dart conditions from block parameters', () => {
  const source =
    'let n = 0; while (n < 2) { if (n === 1) { console.log(n); } else { console.log(0); } n++; }';
  const meta = translator.toMeta(source, 'javascript');
  const dart = translator.fromMeta(meta, 'dart');
  expect(
    meaningDifference(meta, translator.toMeta(dart, 'dart'))
  ).toBeUndefined();
});

const managedAndSwiftReaders = [
  'vb',
  'swift',
  'swift@1',
  'csharp',
  'csharp@5',
  'kotlin',
  'scala',
  'scala@2.9',
  'groovy',
  'dart',
];

it('restores typed subprogram environments and rejects edited captures', () => {
  const grammar = createGrammarTranslator();
  const source = readFileSync(
    new URL(
      '../../examples/programs/callables/function-composition.js',
      import.meta.url
    ),
    'utf8'
  );
  const meta = grammar.toMeta(source, 'javascript');
  for (const target of ['pascal', 'ada', 'zig']) {
    const written = grammar.fromMeta(meta, target);
    expect(meaningDifference(meta, grammar.toMeta(written, target))).toBe(
      undefined
    );
    for (const [needle, change] of [
      ['ut_fn_env, 1)', 'ut_fn_env, 2)'],
      ['ut_fn_env, 1)', 'ut_fn_env, 0)'],
      ['Inner, ut_fn_cons', 'Inner(1), ut_fn_cons'],
      ['Inner, ut_fn_cons', 'value, ut_fn_cons'],
      ['ut_fn_nil))', 'outer))'],
      ['ut_fn_node', 'other_node'],
    ]) {
      const match =
        target === 'zig' ? needle.replace('Inner', 'inner') : needle;
      expect(written).toContain(match);
      expect(() =>
        grammar.toMeta(written.replace(match, change), target)
      ).toThrow(/closure/u);
    }
  }
});

it('unwraps a fallible Kova receiver before the method call', () => {
  const source = `import { mapCreate, mapSet, mapSize } from '../../common-library/common-library.mjs';
function make() {
  console.log(7);
  const m = mapCreate();
  mapSet(m, "x", 1);
  return m;
}
function size(m) {
  console.log(8);
  return mapSize(m);
}
console.log(mapSize(make()));
console.log(size(make()));`;
  const code = translator.translate(source, 'javascript', 'kova');
  expect(code).toContain('(try make(io)).ut_collection_map_size()');
  expect(code).toContain('try (try make(io)).size(io)');
  expect(
    meaningDifference(
      translator.toMeta(source, 'javascript'),
      translator.toMeta(code, 'kova')
    )
  ).toBe(undefined);
});

it('passes Rattle collection handles by value and borrows Rust maps', () => {
  const source = readFileSync(
    new URL(
      '../../examples/programs/callables/function-composition.js',
      import.meta.url
    ),
    'utf8'
  );
  const code = translator.translate(source, 'javascript', 'rattle');
  expect(code).toContain('ut_collection_map_get(ut_fn_env, "tag")');
  expect(code).toContain('ut_collection_map_set(ut_fn_env, "0", ut_fn_slot0)');
  const maps = `import { mapCreate, mapSet, mapGet } from '../../common-library/common-library.mjs';
const m = mapCreate();
mapSet(m, "a", 1);
console.log(mapGet(m, "a"));`;
  const rust = translator.translate(maps, 'javascript', 'rust');
  expect(rust).toContain('map_set(&mut m, "a", 1)');
  expect(rust).toContain('map_get(&m, "a")');
});

it('keeps nested callable slots separate from scalar captures', () => {
  const source = readFileSync(
    new URL(
      '../../examples/programs/callables/function-composition.js',
      import.meta.url
    ),
    'utf8'
  );
  for (const target of ['blood', 'kova', 'crystal']) {
    const code = translator.translate(source, 'javascript', target);
    if (target === 'kova') {
      expect(code).toContain('ut_fn_env.ut_collection_map_get_map("1")');
      expect(code).toContain(
        'ut_fn_env->ut_collection_map_set_map("0", ut_fn_slot0)'
      );
      expect(code).toContain(
        'fn (outer: UtCollection).compose(inner: UtCollection)'
      );
      continue;
    }
    expect(code).toContain('ut_collection_map_get_map(ut_fn_env, "1")');
    if (target !== 'crystal') {
      expect(code).toContain(
        'ut_collection_map_set_map(mut ut_fn_env, "0", ut_fn_slot0)'
      );
      expect(code).toContain(
        'compose(outer: UtCollection, inner: UtCollection)'
      );
    }
  }
});
const environmentReaders = [
  'blood',
  'kova',
  'crystal',
  'objc',
  'fortran',
  'gml',
  'bash',
  'elixir',
  'rattle',
];
it('omits empty Fortran environments and reads earlier C closure headers', () => {
  const source = readFileSync(
    'examples/programs/callables/higher-order-functions.js',
    'utf8'
  );
  const meta = translator.toMeta(source, 'javascript');
  const code = translator.fromMeta(meta, 'fortran', { from: 'javascript' });
  expect(code).toContain('ut_fn_eval0(ut_fn_arg)');
  expect(code).not.toContain('ut_fn_eval0(ut_fn_env,');
  expect(
    meaningDifference(meta, translator.toMeta(code, 'fortran'))
  ).toBeUndefined();
  for (const target of ['c', 'objc']) {
    const output = translator.fromMeta(meta, target, { from: 'javascript' });
    const earlier = output.replaceAll(
      '#ifdef __GNUC__\n__attribute__((unused))\n#endif\n',
      ''
    );
    expect(earlier).not.toEqual(output);
    expect(
      meaningDifference(meta, translator.toMeta(earlier, target))
    ).toBeUndefined();
  }
});
describe('callable values', () => {
  const grammar = createGrammarTranslator();
  const folder = new URL('../../examples/programs/callables/', import.meta.url);

  for (const file of readdirSync(folder).filter((file) =>
    file.endsWith('.js')
  )) {
    it(`reads ${file} back in each supported callable reader`, () => {
      const source = readFileSync(new URL(file, folder), 'utf8');
      const meta = grammar.toMeta(source, 'javascript');
      for (const language of [
        'javascript',
        'typescript',
        'python',
        'go',
        'rust',
        'perl',
        'php',
        'ruby',
        'java',
        'cpp',
        'd',
        'nim',
        ...managedAndSwiftReaders,
        ...environmentReaders,
        ...machineTargetIds,
      ]) {
        const translated = grammar.fromMeta(meta, language);
        expect([
          language,
          meaningDifference(meta, grammar.toMeta(translated, language)),
        ]).toEqual([language, undefined]);
      }
    });
  }

  it('records nested signatures and captures and refuses targets with no callable lowering', () => {
    const source = readFileSync(
      new URL('function-composition.js', folder),
      'utf8'
    );
    const meta = grammar.toMeta(source, 'javascript');
    const compose = meta.functions.find(({ name }) => name === 'compose');
    const signature = 'function<integer;integer>';
    expect(compose.parameters.map(({ type }) => type)).toEqual([
      signature,
      signature,
    ]);
    expect(compose.returnType).toBe(signature);
    expect(compose.body.statements[0].value.captures).toEqual([
      'inner',
      'outer',
    ]);
    const invocations = [];
    walk(meta, (item) => {
      if (item.kind === 'Invoke') {
        invocations.push(item.target.kind);
      }
    });
    expect(invocations).toContain('Call');
    const code = grammar.fromMeta(meta, 'c');
    expect(meaningDifference(meta, grammar.toMeta(code, 'c'))).toBe(undefined);
    for (const [needle, change] of [
      ['fn->eval(fn, x)', 'fn->eval(fn, x+1)'],
      ['ut_fn_env, 1)', 'ut_fn_env, 2)'],
      ['ut_fn_env, 1)', 'ut_fn_env, 0)'],
      ['ut_fn_eval0, 2, inner', 'ut_fn_eval0, 1, inner'],
      ['ut_fn_eval0, 2, inner', 'ut_fn_eval1, 2, inner'],
    ]) {
      expect(code).toContain(needle);
      expect(() => grammar.toMeta(code.replace(needle, change), 'c')).toThrow(
        /Invalid C closure/u
      );
    }
    expect(
      grammar.unsupportedConcepts(
        'function make(n){return ()=>n;} const f=make(1); console.log(f());',
        'javascript',
        'fortran'
      )[0].concept
    ).toBe('function-value');
  });

  it('keeps function values distinct from lazy C choices', () => {
    const choice = 'const n = 2; const r = n < 0 ? 8 % (n - 2) : n;';
    for (const target of ['c', 'objc']) {
      const source = `${choice} console.log(r);`;
      const written = translator.translate(source, 'typescript', target);
      expect(written).toContain('(n < 0 ? 8 % (n - 2) : n)');
      expect(
        meaningDifference(
          translator.toMeta(source, 'typescript'),
          translator.toMeta(written, target)
        )
      ).toBe(undefined);
      for (const mixed of [
        `${choice} const f = () => n; console.log(f());`,
        `function foo(f: (a: number) => number) { return 1; } ${source}`,
      ]) {
        expect(() => translator.translate(mixed, 'typescript', target)).toThrow(
          /function-value/u
        );
      }
    }
  });

  it('distinguishes a reassigned captured binding from a shadowed parameter', () => {
    const source = `function factory(start) {
      let total = start;
      const next = (step) => { total += step; return total; };
      return next;
    }
    const counter = factory(0);
    console.log(counter(2));
    const shadow = (counter, value) => counter + value;
    console.log(shadow(4, 5));`;
    const meta = grammar.toMeta(source, 'javascript');
    const lambda = meta.functions[0].body.statements[1].value;
    expect(lambda.mutableCaptures).toEqual(['total']);
    expect(
      grammar.unsupportedConcepts(source, 'javascript', 'rust')[0].concept
    ).toBe('mutable-closure');
    expect(grammar.fromMeta(meta, 'go')).toContain('total += step');
  });

  it('reads classic function expressions and types reassignable Rust callables', () => {
    const source = `function add(n) { return n + 1; }
      let action = add;
      action = function (n) { return n * 2; };
      console.log(action(9));`;
    const meta = grammar.toMeta(source, 'javascript');
    const es5 = grammar.fromMeta(meta, 'javascript@es5');
    expect(
      meaningDifference(meta, grammar.toMeta(es5, 'javascript'))
    ).toBeUndefined();
    expect(grammar.fromMeta(meta, 'rust')).toContain(
      'let mut action: std::rc::Rc<dyn Fn(i64) -> i64>'
    );
    expect(grammar.fromMeta(meta, 'matlab')).toContain('action = @(n) n * 2;');
  });

  it('writes procedures as callbacks and invokes an inline lambda', () => {
    const source = `function show(n) { console.log(n); }
      function apply(callback) { callback(5); }
      apply(n => show(n));
      console.log((n => n + 1)(6));`;
    const meta = grammar.toMeta(source, 'javascript');
    expect(grammar.fromMeta(meta, 'go')).toContain(
      'func(n int) {\n\t\tshow(n)'
    );
    expect(grammar.fromMeta(meta, 'csharp')).toContain(
      '((System.Func<int, int>)'
    );
  });
});

it('keeps Java closure factories and argument initialization together', () => {
  const source = ['callables/closures-value-capture', 'command-line-arguments']
    .map((name) =>
      readFileSync(
        new URL(`../../examples/programs/${name}.js`, import.meta.url),
        'utf8'
      )
    )
    .join('\n');
  const program = translator.translate(source, 'javascript', 'java');
  for (const declaration of [
    'CommonLibrary.setProcessArguments(',
    'private interface Callable$0 ',
    'private static Callable$0 closure$0(',
  ]) {
    expect(program.split(declaration).length - 1).toBe(1);
  }
});

describe('named function arguments', () => {
  const grammar = createGrammarTranslator();
  const source = `function square(n) { return n * n; }
function twice(f, x) { return f(f(x)); }
console.log(twice(square, 3));`;
  for (const language of [
    'go',
    'rust',
    'c',
    'java',
    'perl',
    'ruby',
    'php',
    'ada',
    'pascal',
    'zig',
    'nim',
    ...managedAndSwiftReaders,
  ]) {
    it(`reads a nested callback invocation through ${language}`, () => {
      const meta = grammar.toMeta(source, 'javascript');
      const code = grammar.fromMeta(meta, language);
      const back = grammar.toMeta(code, language);
      expect(meaningDifference(meta, back)).toBe(undefined);
      expect(back.functions[1].parameters[0].type).toBe(
        'function<integer;integer>'
      );
    });
  }
});

describe('scalar callback boundaries', () => {
  const grammar = createGrammarTranslator();
  it('propagates array elements through forwarding calls to callbacks', () => {
    for (const [array, type] of [
      ['[1.0, 3.5]', 'real'],
      ['[2.0 * 0.5, 3.5]', 'real'],
      ['new Array(2).fill(0.5)', 'real'],
      ['[1, 2]', 'integer'],
    ]) {
      const source = [
        'function square(x) { return x * x; }',
        'function evaluate(f, x) { return f(x); }',
        'function run(values) { return evaluate(square, values[0]); }',
        `const values = ${array}; console.log(run(values));`,
      ].join('\n');
      const meta = grammar.toMeta(source, 'javascript');
      expect(meta.functions[0].parameters[0].type).toBe(type);
      expect(meta.functions[1].parameters[0].type).toBe(
        `function<${type};${type}>`
      );
      for (const target of ['go', 'rust', 'python', 'nim']) {
        const code = grammar.fromMeta(meta, target);
        expect(meaningDifference(meta, grammar.toMeta(code, target))).toBe(
          undefined
        );
      }
    }
  });

  it('infers real parameters at indirect calls and keeps callback types distinct', () => {
    const source = [
      'function utCallback0(n) { return n > 0.25; }',
      'function half(n) { return n / 2.0; }',
      'function testBoth(predicate, second, scale, x) { return predicate(x) && second(scale(x)); }',
      'if (testBoth(utCallback0, utCallback0, half, 1.5)) { console.log(17); }',
    ].join('\n');
    const meta = grammar.toMeta(source, 'javascript');
    for (const fn of meta.functions.slice(0, 2)) {
      expect(fn.parameters[0].type).toBe('real');
    }
    for (const target of ['pascal', 'ada', 'go', 'rust', 'c', 'nim', 'zig']) {
      const code = grammar.fromMeta(meta, target);
      if (target === 'pascal') {
        expect(code).toContain('type UtCallback0_ = function');
        expect(code.match(/type UtCallback/gu)?.length).toBe(2);
      }
      expect(meaningDifference(meta, grammar.toMeta(code, target))).toBe(
        undefined
      );
    }
  });

  for (const [arity, source] of [
    [
      0,
      'function constant() { return 7; } function apply(f) { return f(); } console.log(apply(constant));',
    ],
    [
      1,
      'function show(n) { console.log(n); } function apply(f) { f(42); } apply(show);',
    ],
    [
      2,
      'function add(x, y) { return x + y; } function combine(f, x, y) { return f(x, y); } console.log(combine(add, 8, 7));',
    ],
  ]) {
    it(`round-trips function arguments of arity ${arity}`, () => {
      const meta = grammar.toMeta(source, 'javascript');
      for (const language of [
        'go',
        'rust',
        'cpp',
        'c',
        'java',
        'perl',
        'ruby',
        'php',
        'ada',
        'pascal',
        'zig',
        'nim',
        ...managedAndSwiftReaders,
      ]) {
        const code = grammar.fromMeta(meta, language);
        expect(meaningDifference(meta, grammar.toMeta(code, language))).toBe(
          undefined
        );
      }
    });
  }
  it('retains Rc when it stores a value outside a callback argument', () => {
    const meta = grammar.toMeta(
      'fn square(n: i64) -> i64 { return n * n; } fn main() { let saved = std::rc::Rc::new(square); }',
      'rust'
    );
    expect(meta.main.statements[0].value.callee).toBe('std::rc::Rc::new');
  });
  it('keeps stored references outside the C callback subset', () => {
    const source =
      'function square(n) { return n * n; } const saved = square; console.log(saved(3));';
    expect(
      grammar.unsupportedConcepts(source, 'javascript', 'c')[0].concept
    ).toBe('function-value');
  });
});

it('calls returned closures through call_user_func on PHP 5', () => {
  const grammar = createGrammarTranslator();
  for (const [source, expected] of [
    [
      'function make(x) { return y => x + y; } console.log(make(1)(2));',
      'make(1), 2',
    ],
    ['function make(x) { return () => x; } console.log(make(1)());', 'make(1)'],
  ]) {
    const meta = grammar.toMeta(source, 'javascript');
    const code = grammar.fromMeta(meta, 'php@5');
    expect(code).toContain(`call_user_func(${expected})`);
    expect(
      meaningDifference(meta, grammar.toMeta(code, 'php@5'))
    ).toBeUndefined();
    expect(grammar.fromMeta(meta, 'php')).toContain('make(1)(');
  }
  const text = grammar.toMeta('<?php echo call_user_func("label", 2);', 'php');
  expect(text.main.statements[0].value.kind).toBe('Call');
});

describe('callback recognition', () => {
  const grammar = createGrammarTranslator();
  it('only treats an invoked PHP argument as a named function', () => {
    const source =
      '<?php function square($x) { return $x * $x; } function show($label) { return $label; } echo show("square");';
    const meta = grammar.toMeta(source, 'php');
    expect(meta.main.statements[0].value.arguments[0].kind).toBe('Text');
  });
  it('keeps printed PHP callback names as strings', () => {
    const source =
      '<?php function square($x) { return $x * $x; } function apply($f) { return $f(3); } $label = "square"; echo $label; echo apply($label);';
    expect(grammar.toMeta(source, 'php').main.statements[0].value.kind).toBe(
      'Text'
    );
  });
  it('requires matching PHP value captures', () => {
    const source =
      '<?php function adder($x) { return function ($n) use ($x) { return $x + $n; }; }';
    expect(grammar.toMeta(source, 'php').functions.length).toBe(1);
    for (const bad of [
      '',
      'use ($y)',
      'use (&$x)',
      'use ($x, $x)',
      'use (x)',
      'use ($x, $n)',
    ]) {
      expect(() =>
        grammar.toMeta(source.replace('use ($x)', bad), 'php')
      ).toThrow();
    }
  });
  it('leaves unrelated Ruby methods intact alongside an invoked lambda', () => {
    const source = 'f = ->(n) { n + 1 }\nputs f.call(3)\nputs object.call(4)\n';
    const meta = grammar.toMeta(source, 'ruby');
    expect(meta.main.statements[1].value.kind).toBe('Invoke');
    expect(meta.main.statements[2].value.kind).toBe('Call');
  });
  it('does not delay a C capture expression or capture the lambda parameter', () => {
    const source =
      'function inc(x){return x+1;} function offset(n){return (v)=>inc(v)+n;} const foo=offset(3); console.log(foo(10));';
    const code = grammar.translate(source, 'javascript', 'c');
    expect(code).toContain('ut_fn_box(n)');
    for (const value of ['inc(n)', 'v']) {
      const altered = code.replace('ut_fn_box(n)', `ut_fn_box(${value})`);
      expect(() => grammar.toMeta(altered, 'c')).toThrow(/Invalid C closure/u);
    }
  });

  it('restores immutable captures and refuses shared mutable state', () => {
    for (const source of [
      'function offset(n){return (v)=>n+v;} const foo=offset(3); console.log(foo(10));',
      'function offset(n){return (v)=>n+v;} const foo=offset(4000000000); console.log(foo(10));',
      'function same(f,a) { return x=>f(x)+a; } function inc(x){return x+1;} const fn=same(inc,7);console.log(fn(3));',
    ]) {
      const meta = grammar.toMeta(source, 'javascript');
      for (const target of ['c', 'ada', 'pascal', 'zig']) {
        const code = grammar.fromMeta(meta, target);
        const id = source.startsWith('function same') ? 'a' : 'n';
        expect(code).toContain(
          target === 'c' || target === 'zig'
            ? `ut_fn_box(${id})`
            : `ut_fn_box${target === 'ada' ? ' ' : ''}(${id.toUpperCase()})`
        );
        expect(
          meaningDifference(
            meta,
            grammar.toMeta(code.replaceAll('\n', '\r\n'), target)
          )
        ).toBe(undefined);
      }
    }
    for (const source of [
      'function broken(n){const f=(v)=>v+n;n=9;return f;} const g=broken(4);console.log(g(9));',
      'function offset(utFnEnv){return (v)=>utFnEnv+v;} const g=offset(4);console.log(g(9));',
    ]) {
      for (const target of ['c', 'ada', 'pascal', 'zig']) {
        if (target === 'pascal' && source.includes('utFnEnv')) {
          expect(grammar.translate(source, 'javascript', target)).toContain(
            'ut_fn_box(UtFnEnv)'
          );
        } else {
          expect(() => grammar.translate(source, 'javascript', target)).toThrow(
            /function-value/u
          );
        }
      }
    }
  });

  it('keeps printed closure markers as text', () => {
    for (const [target, marker] of [
      ['zig', '// Immutable unary integer closures.'],
      ['ada', '    -- Immutable unary integer closures.'],
      ['pascal', '{ Immutable unary integer closures. }'],
    ]) {
      const meta = grammar.toMeta(`console.log("${marker}");`, 'javascript');
      const written = grammar.fromMeta(meta, target);
      expect(meaningDifference(meta, grammar.toMeta(written, target))).toBe(
        undefined
      );
    }
  });

  it('rejects reordered, missing or mistyped Java closure captures', () => {
    const source = readFileSync(
      new URL(
        '../../examples/programs/callables/function-composition.js',
        import.meta.url
      ),
      'utf8'
    );
    const code = grammar.fromMeta(grammar.toMeta(source, 'javascript'), 'java');
    for (const [needle, replacement] of [
      ['closure$0(inner, outer)', 'closure$0(outer, inner)'],
      ['closure$0(inner, outer)', 'closure$0(inner)'],
      ['final Callable$0 inner', 'final int inner'],
      ['final Callable$0 inner', 'Callable$0 inner'],
      [
        'outer.invoke(inner.invoke(value))',
        'inner.invoke(inner.invoke(value))',
      ],
      ['new Callable$0() {\n', 'new Callable$1() {\n'],
    ]) {
      expect(code).toContain(needle);
      expect(() =>
        grammar.toMeta(code.replace(needle, replacement), 'java')
      ).toThrow();
    }
  });
});

describe('forwarding methods', () => {
  const grammar = createGrammarTranslator();
  const source =
    'function add(x, y) { return x + y; } function combine(f, x, y) { return f(x, y); } console.log(combine(add, 8, 7));';
  const meta = grammar.toMeta(source, 'javascript');
  it('checks forwarding arguments, target and return in D delegates', () => {
    const code = grammar.fromMeta(meta, 'd');
    expect(meaningDifference(meta, grammar.toMeta(code, 'd'))).toBe(undefined);
    for (const [needle, bad] of [
      ['return .add', '.add'],
      ['return .add', 'return .other'],
      ['arg0, arg1', 'arg1, arg0'],
      ['long arg0', 'double arg0'],
      ['long arg1', 'long arg0'],
    ]) {
      expect(code).toContain(needle);
      expect(() => grammar.toMeta(code.replace(needle, bad), 'd')).toThrow();
    }
  });
  it('rejects altered Java forwarding methods', () => {
    const code = grammar.fromMeta(meta, 'java');
    const call = 'Main.add(arg0, arg1)';
    expect(code).toContain(call);
    expect(meaningDifference(meta, grammar.toMeta(code, 'java'))).toBe(
      undefined
    );
    for (const bad of [
      'Other.add(arg0, arg1)',
      'Main.add(arg1, arg0)',
      'Main.add(arg0, arg0)',
      'Main.other(arg0, arg1)',
    ]) {
      expect(() => grammar.toMeta(code.replace(call, bad), 'java')).toThrow();
    }
  });
});

it('rejects different initializers in a captured Rust callback', () => {
  const grammar = createGrammarTranslator();
  const source = readFileSync(
    new URL(
      '../../examples/programs/callables/function-composition.js',
      import.meta.url
    ),
    'utf8'
  );
  const code = grammar.fromMeta(grammar.toMeta(source, 'javascript'), 'rust');
  const binding = 'let inner = inner.clone();';
  expect(code).toContain(binding);
  for (const bad of [
    'let inner = outer.clone();',
    'let inner = inner.reset();',
    'let inner = inner.clone(); side_effect();',
  ]) {
    expect(() => grammar.toMeta(code.replace(binding, bad), 'rust')).toThrow();
  }
});

it('leaves Rust update blocks inside call arguments to the update reader', () => {
  const grammar = createGrammarTranslator();
  const updates = grammar.toMeta(
    'int value = 2; printf("%d\\n", ++value); printf("%d\\n", value--);',
    'objc'
  );
  const code = grammar.fromMeta(updates, 'rust');
  expect(
    meaningDifference(updates, grammar.toMeta(code, 'rust'))
  ).toBeUndefined();
});

describe('typed delegate signatures', () => {
  const grammar = createGrammarTranslator();
  it('distinguishes a delegate parameter from an unrelated Invoke method', () => {
    const source = `Module Program
Sub Run(f As System.Action)
  f.invoke()
  other.Invoke()
End Sub
End Module`;
    const body = grammar.toMeta(source, 'vb').functions[0].body;
    expect(body.statements[0].expression.kind).toBe('Invoke');
    expect(body.statements[1].expression.callee).toBe('other.Invoke');
  });

  it('rejects mismatched references and malformed delegate argument lists', () => {
    for (const type of [
      'System.Action',
      'System.Func(Of Long, )',
      'System.Func(Of Widget)',
    ]) {
      const source = `Module Program
Function One() As Long
  Return 1
End Function
Sub Main()
  Dim f = CType(AddressOf One, ${type})
End Sub
End Module`;
      expect(() => grammar.toMeta(source, 'vb')).toThrow();
    }
    expect(() =>
      grammar.toMeta(
        'func call(_ f: @escaping (Int,) -> Int) -> Int { return f(1) }',
        'swift'
      )
    ).toThrow();
  });
});

it('keeps ordinary calls and application types separate from callbacks', () => {
  const grammar = createGrammarTranslator();
  const groovy = grammar.toMeta(
    'void run(groovy.lang.Closure f){ f.call(); other.call() }\nvoid ping(){println("ping")}\nrun(this.&ping)',
    'groovy'
  );
  const [closure, other] = groovy.functions[0].body.statements;
  expect(closure.expression.kind).toBe('Invoke');
  expect(other.expression.callee).toBe('other.call');
  const custom = grammar.toMeta(
    'class Program { static int Apply(System.Func<int,Widget> f){return 0;} }',
    'csharp'
  );
  expect(custom.functions[0].parameters[0].type).toBe(
    'source:System . Func < int , Widget >'
  );
  for (const [lang, text] of [
    ['kotlin', 'fun call(f: (Int,) -> Int): Int { return f(1) }'],
    [
      'scala',
      'object Main { def call(f: (Long,) => Long): Long = { return f(1) }}',
    ],
  ]) {
    expect(() => grammar.toMeta(text, lang)).toThrow();
  }
});

it('reads parameterless Ada functions as calls and respects shadowing', () => {
  const declaration = 'function value() { return 73; }';
  for (const body of [
    'console.log(value());',
    'function echo(value) { return value; } console.log(echo(value()));',
  ]) {
    const source = `${declaration} ${body}`;
    const meta = translator.toMeta(source, 'javascript');
    const ada = translator.translate(source, 'javascript', 'ada');
    expect(meaningDifference(meta, translator.toMeta(ada, 'ada'))).toBe(
      undefined
    );
  }
  const callback = translator.toMeta(
    `${declaration} const f = value; console.log(f());`,
    'javascript'
  );
  expect(callback.main.statements[0].value.kind).toBe('FunctionReference');
});

describe('stateful closures with independent storage', () => {
  const functions = `function seed(period) {return [0.0, 0.0];}
function step(memory, value) {return [memory[0] + value, memory[1] + 1.0];}
`;
  const factory = `function build(period) {
  let memory = seed(period);
  return (value) => {
    memory = step(memory, value);
    return memory[0];
  };
}
`;
  const source = `${functions}${factory}const stream = build(3);
const other = build(1);
const next = stream(2.5);
const middle = other(1.0);
const last = stream(3.25);
console.log(next); console.log(middle); console.log(last);`;
  const explicit = `${functions}function build(period) {return seed(period);}
let stream = build(3);
let other = build(1);
stream = step(stream, 2.5);
const next = stream[0];
other = step(other, 1.0);
const middle = other[0];
stream = step(stream, 3.25);
const last = stream[0];
console.log(next); console.log(middle); console.log(last);`;

  it('threads separate state through interleaved calls', () => {
    const meta = translator.toMeta(source, 'javascript');
    expect(
      meaningDifference(meta, translator.toMeta(explicit, 'javascript'))
    ).toBeUndefined();
    const written = translator.fromMeta(meta, 'rust');
    expect(
      meaningDifference(meta, translator.toMeta(written, 'rust'))
    ).toBeUndefined();
  });

  for (const use of [
    'const copy = stream;',
    'stream = other;',
    'const nested = other(stream(1.0));',
    'const plus = stream(2.0) + 1;',
    'const leak = build;',
  ]) {
    it(`rejects unverified stateful closure use ${use}`, () => {
      expect(() =>
        translator.toMeta(`${source}\n${use}`, 'javascript')
      ).toThrow(/stateful/u);
    });
  }
});

it('advances independent stateful generators on each call and checks arity', () => {
  const source = `function seed(start) {return [start, start];}
function step(memory) {return [memory[1], memory[1] + 1];}
function build(start) {
  let memory = seed(start);
  return () => {
    memory = step(memory);
    return memory[0];
  };
}
const first = build(1);
const second = build(7);
const x = first();
const y = second();
const z = first();
console.log(x); console.log(y); console.log(z);`;
  const flat = `function seed(start) {return [start, start];}
function step(memory) {return [memory[1], memory[1] + 1];}
function build(start) {return seed(start);}
let first = build(1);
let second = build(7);
first = step(first);
const x = first[0];
second = step(second);
const y = second[0];
first = step(first);
const z = first[0];
console.log(x); console.log(y); console.log(z);`;
  const meta = translator.toMeta(source, 'javascript');
  expect(
    meaningDifference(meta, translator.toMeta(flat, 'javascript'))
  ).toBeUndefined();
  expect(() =>
    translator.toMeta(source.replace('first();', 'first(8);'), 'javascript')
  ).toThrow(/stateful/u);
  expect(() =>
    translator.toMeta(source.replace('build(7);', 'build();'), 'javascript')
  ).toThrow(/stateful/u);
});

it('stores independent captures and defers the helper to each indexed call', () => {
  const source = `function increment(n) {return n + 1;}
function capture(value) {
  return () => increment(value);
}
const pending = [];
let i = 0;
while (i < 4) {
  pending.push(capture(i));
  i++;
}
console.log(pending[2]());
console.log(pending[0]());`;
  const flat = `function increment(n) {return n + 1;}
function capture(value) {
  return increment(value);
}
const pending = [];
let i = 0;
while (i < 4) {
  pending.push(i);
  i++;
}
console.log(capture(pending[2]));
console.log(capture(pending[0]));`;
  const meta = translator.toMeta(source, 'javascript');
  expect(
    meaningDifference(meta, translator.toMeta(flat, 'javascript'))
  ).toBeUndefined();
  for (const extra of [
    'const alias = pending;',
    'pending.push(1);',
    'const alias = capture;',
    'pending[1](2);',
    'pending.push(capture(pending));',
    'const alias = pending[0];',
    'if (false) { const pending = []; }',
    'const text = `${pending}`;',
  ]) {
    expect(() =>
      translator.toMeta(`${source}\n${extra}`, 'javascript')
    ).toThrow(/closure list/u);
  }
});

it('packs direct variadic calls and preserves spread lists', () => {
  for (const [language, header, body, spread] of [
    [
      'javascript',
      'function show(...items) {',
      'console.log(items[0]); }',
      '...data',
    ],
    ['python', 'def show(*items):', '    print(items[0])', '*data'],
  ]) {
    const source = `${header}\n${body}\nshow(3, 5)\ndata = [8]\nshow(${spread})\n`;
    const result = translator.translate(source, language, 'python');
    expect(result).toContain('show([3, 5])');
    expect(result).toContain('show(data)');
  }
});

it('infers homogeneous variadic arguments before emitting typed code', () => {
  for (const [argumentsText, type] of [
    ['"hello", "world"', 'string'],
    ['1.5, 2.5', 'float64'],
  ]) {
    const source = `function show(...xs) { console.log(xs[0]); }\nshow(${argumentsText});`;
    expect(translator.translate(source, 'javascript', 'go')).toContain(
      `func show(xs []${type})`
    );
  }
});

it('rejects mutable, escaping or mixed variadic bindings', () => {
  for (const source of [
    'function show(...xs) { console.log(xs.length); }\nshow("x", 3);',
    'function show(...xs) { console.log(xs.length); }\nshow(true);',
    'function show(...xs) { xs[0] = 4; }\nshow(3);',
    'function show(...xs) { return xs; }\nshow(3);',
    'function show(...xs) { console.log(xs.length); }\nconst f = show;\nf(3);',
    'function show(...xs) { console.log(xs[0]); }\nconst a = [1];\nshow(2, ...a);',
  ]) {
    expect(() => translator.toMeta(source, 'javascript')).toThrow();
  }
});

it('binds literal keywords by parameter name even without defaults', () => {
  for (const [parameters, args] of [
    ['x, y, z', 'z=4, x=1, y=2'],
    ['x, y=2, z=0', 'z=4, x=1'],
    ['x, y=2, z=0', '1, z=4, y=2'],
  ]) {
    const source = `def encode(${parameters}): return (x*10+y)*10+z\nprint(encode(${args}))`;
    expect(translator.translate(source, 'python', 'javascript')).toContain(
      'encode(1, 2, 4)'
    );
  }
  for (const args of [
    'x=1, x=4',
    'y=1, x=2, z=4',
    'y=1, 3',
    'y=first(), x=last()',
    'x=1',
  ]) {
    expect(() =>
      translator.toMeta(
        `def pick(x, y): return x\nprint(pick(${args}))`,
        'python'
      )
    ).toThrow();
  }
});

it('binds destructured fields in signature order and fills only absent keys', () => {
  const definition =
    'function combine({left, right = 9}) {return left - right;}\n';
  const source = `${definition}console.log(combine({right: 0, left: 3}));\nconsole.log(combine({left: 5}));`;
  const result = translator.translate(source, 'javascript', 'python');
  expect(result).toContain('combine(3, 0)');
  expect(result).toContain('combine(5, 9)');
  for (const use of [
    'combine({right: 4})',
    'combine({left: 1, left: 2})',
    'combine({right: first(), left: last()})',
    'combine({left: 1, extra: 4})',
    'const alias = combine',
  ]) {
    expect(() =>
      translator.toMeta(`${definition}${use};`, 'javascript')
    ).toThrow();
  }
});

it('rejects escaping, captured or incomplete typed records', () => {
  const definition =
    'struct Pair { x: i64, y: i64 }\nfn combine(p: Pair) -> i64';
  const invocation = 'fn main() {println!("{}", combine(Pair {y: 2, x: 5}));}';
  const source = `${definition} {return p.x - p.y;}\n${invocation}`;
  expect(translator.translate(source, 'rust', 'python')).toContain(
    'combine(5, 2)'
  );
  for (const invalid of [
    source.replace('p.x', 'p.z'),
    source.replace('return', 'let alias = p; return'),
    source.replace('return', 'let x = 1; return'),
    source.replace('y: 2, ', ''),
    source.replace('Pair {y', 'Other {y'),
  ]) {
    expect(() => translator.toMeta(invalid, 'rust')).toThrow();
  }
});

it('checks machine closure tags, captures and direct calls before readback', () => {
  const grammar = createGrammarTranslator();
  const source = readFileSync(
    new URL(
      '../../examples/programs/callables/function-composition.js',
      import.meta.url
    ),
    'utf8'
  );
  const meta = grammar.toMeta(source, 'javascript');
  const wat = grammar.fromMeta(meta, 'wat');
  for (const [needle, change] of [
    ['i64.const 0\n    i64.ne', 'i64.const 1\n    i64.ne'],
    ['local.get $ut_fn_slot1', 'local.get $ut_fn_slot0'],
    ['call $square', 'call $add_one'],
  ]) {
    expect(wat).toContain(needle);
    expect(() => grammar.toMeta(wat.replace(needle, change), 'wat')).toThrow(
      /machine closure/u
    );
  }
});

it('reads machine callbacks even when only named functions are passed', () => {
  const grammar = createGrammarTranslator();
  const source =
    'function inc(x){return x+1;} function run(f,n){return f(n);} console.log(run(inc,4));';
  const meta = grammar.toMeta(source, 'javascript');
  for (const target of machineTargetIds) {
    expect(
      meaningDifference(
        meta,
        grammar.toMeta(grammar.fromMeta(meta, target), target)
      )
    ).toBeUndefined();
  }
});

it('checks callable equivalents in MATLAB, R, Lean and Rocq', () => {
  const folder = new URL('../../examples/programs/callables/', import.meta.url);
  for (const file of readdirSync(folder).filter((item) =>
    item.endsWith('.js')
  )) {
    const source = readFileSync(new URL(file, folder), 'utf8');
    for (const to of ['matlab', 'r', 'lean', 'rocq']) {
      const result = checkEquivalence(translator, {
        source,
        from: 'javascript',
        to,
      });
      expect([file, to, result.equivalent]).toEqual([file, to, true]);
    }
  }
});

it('binds Crystal proc parameters and references without rewriting unrelated calls', () => {
  const source = `def twice(f, x)
  return f.call(f.call(x))
end
def inc(x)
  return x + 1
end
add = ->(x : Int64) { x + 2 }
puts(twice(->inc(Int64), add.call(3)))
`;
  const result = translator.translate(source, 'crystal', 'javascript');
  expect(result).toContain('f(f(x))');
  expect(result).toContain('twice(inc, add(3))');
  expect(() =>
    translator.toMeta(source.replace('->inc(Int64)', '->inc'), 'crystal')
  ).toThrow();
  expect(() =>
    translator.toMeta(source.replace('x : Int64', 'x'), 'crystal')
  ).toThrow();
  expect(
    translator.translate('puts(other.call(1))\n', 'crystal', 'javascript')
  ).toContain('other.call(1)');
});

it('reads Rattle procedure pointers and returned move closures', () => {
  const source = `fn ping() {
    println!("{}", "ping");
}
fn twice(n: i64) -> i64 {
    return n * 2;
}
fn apply(f: fn(), g: fn(i64) -> i64) -> i64 {
    f();
    return g(3);
}
fn compose(f: impl Fn(i64) -> i64, g: impl Fn(i64) -> i64) -> impl Fn(i64) -> i64 {
    return move |x| f(g(x));
}
fn main() {
    let both = compose(twice, twice);
    println!("{}", both(apply(ping, twice)));
}`;
  const meta = translator.toMeta(source, 'rattle');
  const params = meta.functions[2].parameters;
  expect(params[0].type).toBe('function<;nothing>');
  expect(params[1].type).toBe('function<integer;integer>');
  const js = translator.translate(source, 'rattle', 'javascript');
  expect(js).toContain('return (x) => f(g(x));');
  expect(js).toContain('both(apply(ping, twice))');
  const invalid = source.replace('fn(i64) -> i64', 'fn(i64) ->');
  expect(() => translator.toMeta(invalid, 'rattle')).toThrow();
});
