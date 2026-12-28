import { translationOnly } from './translation-only.js';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'test-anywhere';

import {
  checkEquivalence,
  createTranslator,
  parseFragment,
  translateFragment,
} from '../src/index.js';
import { rewrite, sameMeaning } from '../src/meta/tree.js';

const point = readFileSync(
  new URL('../../examples/translation/point-class.txt', import.meta.url),
  'utf8'
);
const pointInstances = readFileSync(
  new URL('../../examples/translation/point-instances.txt', import.meta.url),
  'utf8'
);
const pair = `pub struct Pair<A, B> {
    pub letter: A,
    pub count: B,
}

impl<X, Y> Pair<Y, X> {
    // Assign both values.
    pub fn new(count: X, character: Y) -> Self {
        Self { count, letter: character }
    }
}
`;

describe('record programs', () => {
  it('carries named field sorts and mutations through whole programs and meta', () => {
    const source = readFileSync(
      new URL(
        '../../examples/programs/collections/record-write.js',
        import.meta.url
      ),
      'utf8'
    );
    const translator = createTranslator();
    const original = translator.toMeta(source, 'javascript');
    expect(
      original.definitions[0].fields.map(({ name, type }) => [name, type])
    ).toEqual([
      ['x', 'integer'],
      ['y', 'integer'],
    ]);
    expect(
      original.main.statements.some(({ kind }) => kind === 'RecordFieldWrite')
    ).toBe(true);
    const authored = rewrite(original, (node) => {
      const declaration = { ...node };
      delete declaration.elementsAssigned;
      return declaration;
    });
    const rust = translator.fromMeta(authored, 'rust');
    expect(rust).toContain('pub x: i64');
    expect(rust).toContain('let mut point');
    expect(rust).toContain('point.x = point.x + 8;');
    expect(sameMeaning(original, translator.toMeta(rust, 'rust'))).toBe(true);
    const libraryRust = translator.fromMeta(authored, 'rust', {
      commonLibrary: true,
    });
    expect(libraryRust).toContain('write_integer(point.x);');
    expect(sameMeaning(original, translator.toMeta(libraryRust, 'rust'))).toBe(
      true
    );
    for (const to of [
      'bash',
      'rocq',
      'nasm',
      'javascript@es5',
      'wat',
      'english',
      'ruby',
    ]) {
      expect(translator.unsupportedConcepts(source, 'javascript', to)).toEqual(
        []
      );
      expect(
        checkEquivalence(translator, { source, from: 'javascript', to })
          .equivalent
      ).toBe(true);
      expect(
        translator.unsupportedConcepts(point, 'javascript', to)[0].concept
      ).toBe('record');
    }
  });
});

describe('record definitions', () => {
  it('round trips a class constructor through Rust and meta', () => {
    const original = parseFragment(point, 'javascript');
    expect(original.kind).toBe('definitions');
    expect(original.program.definitions[0].fields).toEqual([
      { kind: 'RecordField', name: 'x', parameter: 'horizontal' },
      { kind: 'RecordField', name: 'y', parameter: 'vertical' },
    ]);
    const rust = translateFragment(point, 'javascript', 'rust');
    expect(rust).toContain('pub struct Point<Field0, Field1>');
    expect(rust).toContain('pub fn new(horizontal: Field0, vertical: Field1)');
    expect(rust).not.toContain('fn main');
    const recovered = parseFragment(rust, 'rust');
    expect(recovered.kind).toBe('definitions');
    expect(sameMeaning(original.program, recovered.program)).toBe(true);
    const javascript = translateFragment(rust, 'rust', 'javascript');
    expect(
      sameMeaning(
        original.program,
        parseFragment(javascript, 'javascript').program
      )
    ).toBe(true);
  });

  it('maps Rust generic arguments to constructor bindings and keeps comments', () => {
    const javascript = translateFragment(pair, 'rust', 'javascript');
    expect(javascript).toContain('// Assign both values.');
    expect(javascript).toContain('constructor(count, character)');
    expect(javascript).toContain('this.letter = character;');
    const rust = translateFragment(javascript, 'javascript', 'rust');
    expect(
      sameMeaning(
        parseFragment(pair, 'rust').program,
        parseFragment(rust, 'rust').program
      )
    ).toBe(true);
  });

  it('round trips several records, including a constructor with no parameters', () => {
    const source = `// Empty record.\nclass Empty { constructor() {} }\n\n${point}`;
    const rust = translateFragment(source, 'javascript', 'rust');
    const javascript = translateFragment(rust, 'rust', 'javascript');
    expect(javascript).toContain('// Empty record.');
    expect(javascript).toContain('constructor()');
    expect(
      parseFragment(javascript, 'javascript').program.definitions.length
    ).toBe(2);
  });

  it('rejects constructor effects and targets outside the supported class syntax', () => {
    for (const source of [
      'class SideEffect { constructor(x) { console.log(x); this.x = x; } }',
      'class Duplicate { constructor(x, y) { this.x = x; this.y = x; } }',
      'class Prototype { constructor(x) { this.__proto__ = x; } }',
    ]) {
      expect(() => translateFragment(source, 'javascript', 'rust')).toThrow();
    }
    expect(() =>
      translateFragment(point, 'javascript', 'javascript@es5')
    ).toThrow();
    expect(() => translateFragment(point, 'javascript@es5', 'rust')).toThrow();
    const python = translateFragment(point, 'javascript', 'python');
    expect(
      sameMeaning(
        parseFragment(point, 'javascript').program,
        parseFragment(python, 'python').program
      )
    ).toBe(true);
    expect(() =>
      translateFragment(
        point.replace('this.x', 'this.__x'),
        'javascript',
        'python'
      )
    ).toThrow('Unsupported Python record member');
  });

  it('round trips a program constructing different instances and reading fields', () => {
    const translator = createTranslator();
    const original = translator.toMeta(pointInstances, 'javascript');
    const statements = original.main.statements.filter(
      ({ kind }) => kind !== 'Blank'
    );
    expect(statements[0].value.kind).toBe('RecordConstruction');
    expect(statements[2].value.kind).toBe('RecordFieldRead');
    expect(statements[2].type).toBe('integer');
    const rust = translator.fromMeta(original, 'rust');
    expect(rust).toContain(
      'let first_point = Point::new(-8 as i64, 6 as i64);'
    );
    expect(rust).toContain('let horizontal: i64 = first_point.x;');
    const reread = translator.toMeta(rust, 'rust');
    expect(sameMeaning(original, reread)).toBe(true);
    const recovered = translator.fromMeta(reread, 'javascript');
    expect(recovered).toContain('const horizontal = firstPoint.x;');
    expect(
      sameMeaning(original, translator.toMeta(recovered, 'javascript'))
    ).toBe(true);
  });

  it('rejects instance aliases, sort-changing writes, unknown fields, and forward class references', () => {
    const binding = 'const p = new Point(2, 3);';
    const unsupported = [
      `${point}\n${binding}\nconst alias = p;`,
      `${point}\n${binding}\np.x = "invalid";`,
      `${point}\n${binding}\nconsole.log(p.unknown);`,
      `${binding}\n${point}`,
      `${point}\nconst p = new Point(-0, 3);`,
      `${point}\nconst p = new Point(2147483648, 3);`,
      `${point}\nconst p = new Point(2);`,
      `${point}\nconst console = new Point(2, 3);`,
      `${point}\nconst p = new Point('%s', 'value');\nconsole.log(p.x, p.y);`,
      `${point}\nconst p = new Point('\\x25s', 'value');\nconsole.log(p.x);`,
    ];
    for (const source of unsupported) {
      expect(() => translateFragment(source, 'javascript', 'rust')).toThrow();
    }
  });

  it('rejects Rust narrowing casts, boolean casts and custom formatting', () => {
    const record = translateFragment(point, 'javascript', 'rust');
    for (const [argument, format] of [
      ['270 as u8', '{}'],
      ['true as i64', '{}'],
      ['2', '{:?}'],
    ]) {
      const source = `${record}\nfn main() {
        let p = Point::new(${argument}, 3);
        println!("${format}", p.x);
      }`;
      expect(() => translateFragment(source, 'rust', 'javascript')).toThrow();
    }
  });
});

describe('TypeScript record constructors', () => {
  const translator = createTranslator();
  for (const [file, language, field] of [
    ['record-write.js', 'javascript', 'declare x: number;'],
    ['record-sorts.rs', 'rust', 'declare enabled: boolean;'],
  ]) {
    it(`preserves constructor sorts and updates from ${language}`, () => {
      const source = readFileSync(
        new URL(`../../examples/programs/collections/${file}`, import.meta.url),
        'utf8'
      );
      const expected = translator.toMeta(source, language);
      const output = translator.fromMeta(expected, 'typescript');
      expect(output).toContain(field);
      expect(
        sameMeaning(expected, translator.toMeta(output, 'typescript'))
      ).toBe(true);
      expect(() =>
        translator.toMeta(
          output.replace(field, field.replace(/number|boolean/u, 'string')),
          'typescript'
        )
      ).toThrow('Record field and parameter types must agree');
    });
  }
  it('keeps open and empty constructors distinct from classes with methods', () => {
    const expected = translator.toMeta(
      `class Empty { // init\nconstructor() {} }\n${point}`,
      'javascript'
    );
    const output = translator.fromMeta(expected, 'typescript');
    expect(output).toContain('declare x: unknown;');
    expect(sameMeaning(expected, translator.toMeta(output, 'typescript'))).toBe(
      true
    );
  });
});

describe('Python record constructors', () => {
  const translator = createTranslator();
  for (const [file, language] of [
    ['record-write.js', 'javascript'],
    ['record-sorts.rs', 'rust'],
  ]) {
    it(`preserves construction, writes and printed fields from ${language}`, () => {
      const source = readFileSync(
        new URL(`../../examples/programs/collections/${file}`, import.meta.url),
        'utf8'
      );
      const expected = translator.toMeta(source, language);
      for (const target of [
        'python',
        'python@3',
        'python@3.13',
        'python@3.12',
        'python@3.5',
        'python@2',
      ]) {
        const output = translator.translate(source, language, target, {
          allowPartial: false,
        });
        expect(output).toContain('def __init__(self, ');
        if (language === 'rust') {
          expect(output).toContain('setting.enabled = False');
          expect(output).toContain('str(setting.enabled).lower()');
          if (target === 'python') {
            const capitalized = output.replace(
              'str(setting.enabled).lower()',
              'setting.enabled'
            );
            expect(() =>
              translator.translate(capitalized, target, 'rust', {
                allowPartial: false,
              })
            ).toThrow();
          }
        }
        expect(sameMeaning(expected, translator.toMeta(output, target))).toBe(
          true
        );
      }
    });
  }
});

it('keeps reordered Rust constructor arguments and a local str distinct from Python str()', () => {
  const source = readFileSync(
    new URL('../../examples/translation/record-binding.txt', import.meta.url),
    'utf8'
  );
  const translator = createTranslator();
  for (const to of ['python', 'python@3.5', 'python@2']) {
    const { equivalent, translation } = checkEquivalence(translator, {
      source,
      from: 'rust',
      to,
    });
    expect(equivalent).toBe(true);
    expect(translation).toContain('str_ = Lamp(2, True)');
    expect(translation).toContain('str(str_.enabled).lower()');
    if (to !== 'python@2') {
      if (!translationOnly) {
        expect(
          execFileSync('python3', ['-c', translation], { encoding: 'utf8' })
        ).toBe('true\n2 false\n');
      }
    }
  }
});

it('refuses a record type that would shadow the Python text conversion', () => {
  const source =
    'class str { constructor(x) { this.x = x; } } const value = new str(true); console.log(value.x);';
  expect(() =>
    createTranslator().translate(source, 'javascript', 'python', {
      allowPartial: false,
    })
  ).toThrow('A Python record named str would hide text conversion');
});

describe('Dynamic record constructors', () => {
  const translator = createTranslator();
  for (const [to, declaration] of [
    ['csharp', 'var'],
    ['csharp@5', 'var'],
    ['dart', 'final'],
    ['groovy', 'def'],
  ]) {
    it(`preserves typed mutations and reordered constructor arguments in ${to}`, () => {
      for (const [file, from] of [
        ['programs/collections/record-write.js', 'javascript'],
        ['programs/collections/record-sorts.rs', 'rust'],
        ['translation/record-binding.txt', 'rust'],
      ]) {
        const source = readFileSync(
          new URL(`../../examples/${file}`, import.meta.url),
          'utf8'
        );
        const original = translator.toMeta(source, from);
        const output = translator.translate(source, from, to, {
          allowPartial: false,
        });
        const name = original.definitions[0].name;
        expect(output).toContain(
          `${declaration} ${original.main.statements[0].name} = new ${name}(`
        );
        expect(sameMeaning(original, translator.toMeta(output, to))).toBe(true);
      }
    });

    it(`rejects broken field bindings or writes in ${to}`, () => {
      const source = `${point}\nconst p = new Point(1, 2); p.x = 9; console.log(p.x);`;
      const output = translator.translate(source, 'javascript', to, {
        allowPartial: false,
      });
      if (to.startsWith('csharp')) {
        expect(output).toContain('new Point(1L, 2L)');
        expect(output).toContain('p.x = 9L;');
      }
      for (const changed of [
        output.replace('this.y = vertical', 'this.y = horizontal'),
        output.replace(' x;', ' z;'),
        output.replace(/p\.x = 9L?/u, 'p.x = true'),
      ]) {
        expect(() =>
          translator.translate(changed, to, 'rust', { allowPartial: false })
        ).toThrow();
      }
    });
  }
});

it('keeps output procedures callable when a record variable uses their name', () => {
  const translator = createTranslator();
  for (const [to, name] of [
    ['dart', 'print'],
    ['groovy', 'println'],
  ]) {
    const source = `${point}\nconst ${name} = new Point(1, 2); console.log(${name}.x);`;
    const { equivalent, translation } = checkEquivalence(translator, {
      source,
      from: 'javascript',
      to,
    });
    expect(equivalent).toBe(true);
    expect(translation).toContain(`${name}(${name}_.x)`);
  }
});

it('guards C# record output conversions and class names', () => {
  const translator = createTranslator();
  const source = readFileSync(
    new URL(
      '../../examples/programs/collections/record-sorts.rs',
      import.meta.url
    ),
    'utf8'
  );
  const output = translator.translate(source, 'rust', 'csharp', {
    allowPartial: false,
  });
  for (const changed of [
    output.replace('.ToLowerInvariant()', ''),
    output.replace('InvariantCulture', 'CurrentCulture'),
  ]) {
    expect(changed).not.toBe(output);
    expect(() =>
      translator.translate(changed, 'csharp', 'rust', { allowPartial: false })
    ).toThrow();
  }
  for (const name of ['System', 'Program', 'Main', 'x']) {
    expect(() =>
      translator.translate(
        point.replace('Point', name),
        'javascript',
        'csharp',
        { allowPartial: false }
      )
    ).toThrow();
  }
});

describe('local record scalar replacement', () => {
  const translator = createTranslator();
  it('retains only observable literal stores and checks the translated values', () => {
    const source = readFileSync(
      'examples/programs/collections/record-sorts.rs',
      'utf8'
    );
    for (const to of ['english', 'wat', 'c', 'ruby', 'bash']) {
      expect(
        checkEquivalence(translator, { source, from: 'rust', to }).equivalent
      ).toBe(true);
    }
    const options = { source, from: 'rust', to: 'english' };
    const { translation } = checkEquivalence(translator, options);
    expect(translation).not.toContain('north');
    expect(translation).toContain('false');
    expect(
      checkEquivalence(translator, {
        ...options,
        translation: translation.replace('false', 'true'),
      }).equivalent
    ).toBe(false);
  });
  it('preserves earlier reads, dependent copies and arithmetic even if later overwritten', () => {
    const source = `${point}
const p=new Point(1,2);
console.log(p.x);
p.y=p.x;
p.x=p.x+8;
p.x=7;
console.log(p.y,p.x);`;
    const { translation, equivalent } = checkEquivalence(translator, {
      source,
      from: 'javascript',
      to: 'javascript@es5',
    });
    expect(equivalent).toBe(true);
    expect(translation).toContain('pY = pX;');
    expect(translation).toContain('pX += 8;');
    if (!translationOnly) {
      expect(
        execFileSync(process.execPath, ['-e', translation], {
          encoding: 'utf8',
        })
      ).toBe('1\n1 7\n');
    }
  });
  it('keeps records with escapes, aliases and unbound uses unsupported', () => {
    for (const tail of [
      'console.log(p);',
      'const alias = p;console.log(alias.x);',
      'console.log(q.x);',
    ]) {
      const source = `${point}
const p = new Point(1,2); ${tail}`;
      expect(() =>
        translator.translate(source, 'javascript', 'ruby', {
          allowPartial: false,
        })
      ).toThrow();
    }
  });
});
