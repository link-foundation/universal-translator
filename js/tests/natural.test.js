import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'test-anywhere';

import { runCli } from '../../bin/universal-translator.js';
import { programFiles } from '../../examples/programs/verify-native.mjs';
import { SentenceReader } from '../src/natural/reader.js';
import { tokenize } from '../src/natural/tokens.js';
import { meaningDifference, sameMeaning } from '../src/meta/tree.js';
import {
  checkDescription,
  checkText,
  createTranslator,
  grammarLanguageIds,
  naturalLanguage,
  naturalLanguageIds,
  readNatural,
  semanticPrimes,
  writeNatural,
} from '../src/index.js';

const translator = createTranslator();
const { expectedNaturalTexts } =
  await import('../../examples/programs/write-natural.mjs');
const texts = expectedNaturalTexts();

// The 30 most spoken languages and Hebrew, each in a small
// controlled version, and the controlled language standards it names.
const languages = [
  'english',
  'chinese',
  'hindi',
  'spanish',
  'french',
  'arabic',
  'bengali',
  'portuguese',
  'russian',
  'urdu',
  'indonesian',
  'german',
  'japanese',
  'marathi',
  'telugu',
  'turkish',
  'tamil',
  'vietnamese',
  'korean',
  'italian',
  'persian',
  'swahili',
  'tagalog',
  'thai',
  'polish',
  'ukrainian',
  'hausa',
  'hebrew',
  'gujarati',
  'punjabi',
  'dutch',
];
const profiles = {
  'english-asd-ste100': 'ASD-STE100 Simplified Technical English',
  'english-ace': 'Attempto Controlled English',
  'english-gellish': 'Gellish Formal English',
  'dutch-gellish': 'Gellish Formeel Nederlands',
  'english-sbvr': 'SBVR Structured English',
  'english-plain-language': 'Plain language, ISO 24495-1',
  'minimal-english': 'Minimal English',
  'minimal-french': 'Minimal French',
  'minimal-polish': 'Minimal Polish',
  'minimal-arabic': 'Minimal Arabic',
  'minimal-bengali': 'Minimal Bengali',
  'minimal-chinese': 'Minimal Chinese',
  'minimal-dutch': 'Minimal Dutch',
  'minimal-german': 'Minimal German',
  'minimal-gujarati': 'Minimal Gujarati',
  'minimal-hausa': 'Minimal Hausa',
  'minimal-hebrew': 'Minimal Hebrew',
  'minimal-hindi': 'Minimal Hindi',
  'minimal-indonesian': 'Minimal Indonesian',
  'minimal-italian': 'Minimal Italian',
  'minimal-japanese': 'Minimal Japanese',
  'minimal-korean': 'Minimal Korean',
  'minimal-marathi': 'Minimal Marathi',
  'minimal-persian': 'Minimal Persian',
  'minimal-portuguese': 'Minimal Portuguese',
  'minimal-punjabi': 'Minimal Punjabi',
  'minimal-russian': 'Minimal Russian',
  'minimal-spanish': 'Minimal Spanish',
  'minimal-swahili': 'Minimal Swahili',
  'minimal-tagalog': 'Minimal Tagalog',
  'minimal-tamil': 'Minimal Tamil',
  'minimal-telugu': 'Minimal Telugu',
  'minimal-thai': 'Minimal Thai',
  'minimal-turkish': 'Minimal Turkish',
  'minimal-ukrainian': 'Minimal Ukrainian',
  'minimal-urdu': 'Minimal Urdu',
  'minimal-vietnamese': 'Minimal Vietnamese',
  'english-e-prime': 'E-Prime',
  'english-basic-english': 'Basic English',
  'english-special-english': 'VOA Special English',
  'english-globish': 'Globish',
  'english-british': 'English (British)',
};

describe('controlled natural languages', () => {
  it('describes at least 30 natural languages and every named standard', () => {
    const ids = naturalLanguageIds();
    expect(languages.length).toBe(31);
    for (const id of [...languages, ...Object.keys(profiles)]) {
      expect(ids).toContain(id);
    }
    for (const [id, label] of Object.entries(profiles)) {
      expect(naturalLanguage(id).label).toContain(label);
    }
    expect(naturalLanguage('english').profile).toBe('cnl-default');
  });

  it('lists the 65 semantic primes with English exponents', () => {
    const primes = semanticPrimes();
    expect(primes.length).toBe(65);
    for (const { exponents } of primes) {
      expect(exponents.english?.length).toBeGreaterThan(0);
    }
  });

  it('has the semantic primes and a minimal version in every language', () => {
    for (const id of languages) {
      const missing = semanticPrimes()
        .filter(({ exponents }) => !exponents[id]?.length)
        .map(({ prime }) => prime);
      expect([id, ...missing]).toEqual([id]);
      expect(naturalLanguage(`minimal-${id}`).base).toBe(id);
    }
  });

  it('keeps the rules of every language description', () => {
    for (const id of naturalLanguageIds()) {
      expect([id, ...checkDescription(id)]).toEqual([id]);
    }
  });
});

describe('every task in every natural language', () => {
  it('matches every file under examples/programs/natural', () => {
    const tasks = programFiles({
      callables: false,
      collections: false,
      io: false,
      objects: false,
    }).filter(({ language }) => language === 'javascript');
    expect(texts.length).toBe(tasks.length * naturalLanguageIds().length);
    for (const { path, text } of texts) {
      expect(readFileSync(path, 'utf8')).toBe(text);
    }
  });

  for (const language of naturalLanguageIds()) {
    it(`reads every ${language} text back to the same meaning`, () => {
      for (const { meta, text, task } of texts.filter(
        (entry) => entry.language === language
      )) {
        // The operand types distinguish real and whole division in prose.
        const back = translator.toMeta(text, language);
        const same = sameMeaning(meta, back);
        expect([task, language, same || meaningDifference(meta, back)]).toEqual(
          [task, language, true]
        );
      }
    });
  }

  it('keeps the rules of the controlled language in every text', () => {
    for (const { text, language, task } of texts) {
      expect([task, language, ...checkText(text, language)]).toEqual([
        task,
        language,
      ]);
    }
  });

  const representativeTexts = texts.filter(({ language }) =>
    ['russian', 'chinese', 'minimal-english'].includes(language)
  );
  for (const target of grammarLanguageIds) {
    it(`translates representative natural texts to ${target}`, () => {
      const references = new Map();
      const declined = new Map();
      for (const { text, language, task, meta } of representativeTexts) {
        const key = task;
        if (!declined.has(key)) {
          declined.set(
            key,
            translator.unsupportedConceptsOfMeta(meta, target, {
              from: language,
            }).length > 0
          );
        }
        // A pair the support declarations decline is refused, not written.
        if (declined.get(key)) {
          expect(() => translator.translate(text, language, target)).toThrow(
            `${target} does not support`
          );
          continue;
        }
        // Every natural version of a task shares its reference program.
        if (!references.has(key)) {
          const source = translator.fromMeta(meta, target);
          references.set(key, {
            source,
            meta: translator.toMeta(source, target),
          });
        }
        const reference = references.get(key);
        const code = translator.translate(text, language, target);
        expect([
          task,
          target,
          code === reference.source ||
            sameMeaning(translator.toMeta(code, target), reference.meta),
        ]).toEqual([task, target, true]);
      }
    });
  }

  it('spells a real past 1e21 with its exponent and reads it back', () => {
    const program = 'const x = 1e21;\nconsole.log(x / 1e-7);\n';
    const words = translator.translate(program, 'javascript', 'english');
    expect(words).toContain('1e+21');
    expect(words).toContain('1e-7');
    expect(words).not.toContain('.0');
    expect(
      sameMeaning(
        translator.toMeta(words, 'english'),
        translator.toMeta(program, 'javascript')
      )
    ).toBe(true);
  });

  it('translates programming languages to words through the translator', () => {
    const python = readFileSync(
      'examples/programs/translated/factorial/factorial.py',
      'utf8'
    );
    const words = translator.translate(python, 'python', 'spanish');
    expect(words).toContain('factorial');
    expect(
      sameMeaning(
        translator.toMeta(words, 'spanish'),
        translator.toMeta(python, 'python')
      )
    ).toBe(true);
  });
});

describe('rule checks catch violations', () => {
  it('limits sentence length (ASD-STE100)', () => {
    const long = `Write ${Array(25).fill('x').join(' plus ')}.`;
    expect(checkText(long, 'english-asd-ste100').join()).toContain('words');
  });

  it('forbids forms of "to be" (E-Prime)', () => {
    expect(
      checkText('If x is 0, do this:', 'english-e-prime').join()
    ).toContain('forbidden "is"');
  });

  it('forbids "shall" (plain language)', () => {
    expect(
      checkText('The total shall be 0.', 'english-plain-language').join()
    ).toContain('forbidden "shall"');
  });

  it('requires an allowed first word (Attempto Controlled English)', () => {
    expect(checkText('Perhaps write x.', 'english-ace').join()).toContain(
      'starts with "Perhaps"'
    );
  });

  it('requires the Gellish relation phrases', async () => {
    const { checkDescription: check } = await import('../src/natural/rules.js');
    const gellish = naturalLanguage('english-gellish');
    const saved = gellish.templates;
    gellish.templates = {
      ...saved,
      assign: ['{name} becomes {value}'],
      'set-element': ['item {index} of {name} becomes {value}'],
    };
    try {
      expect(check('english-gellish').join()).toContain(
        'relation "has as new value"'
      );
    } finally {
      gellish.templates = saved;
    }
  });

  it('rejects sentences outside the grammar', () => {
    expect(() => readNatural('Dance with the moon.', 'english')).toThrow();
  });
});

describe('command line', () => {
  const cli = (argv, input = '') => {
    const output = [];
    const errors = [];
    const status = runCli(argv, {
      read: () => input,
      write: (text) => output.push(text),
      stdout: (text) => output.push(text),
      stderr: (text) => errors.push(text),
    });
    return { status, output: output.join(''), errors: errors.join('\n') };
  };

  it('lists natural languages and translates words', () => {
    expect(cli(['languages']).output).toContain('russian\tRussian (natural)\n');
    const words = writeNatural(
      translator.toMeta('console.log("Hi");', 'javascript'),
      'english'
    );
    expect(cli(['translate', 'english', 'python'], words).output).toContain(
      'print("Hi")'
    );
    expect(cli(['check-words', 'english-e-prime'], 'X is 1.').status).toBe(1);
  });
});

it('distinguishes a neutral name from the localized spelling of another name', () => {
  const program =
    'const digits = 7; const digit = 3; const lastDigit = digit; console.log(digits - lastDigit);';
  for (const id of ['indonesian', 'minimal-indonesian']) {
    const words = translator.translate(program, 'javascript', id);
    expect(
      sameMeaning(
        translator.toMeta(program, 'javascript'),
        translator.toMeta(words, id)
      )
    ).toBe(true);
  }
});

describe('natural sentence slots', () => {
  it('only reads spans that can still match the template', () => {
    const language = naturalLanguage('english');
    const template = tokenize('{left} plus {right}', language, {
      templates: true,
    });
    const tokens = tokenize('a plus (b plus c) plus d e', language);
    const spans = [];
    const result = new SentenceReader(language).match(
      template,
      tokens,
      0,
      tokens.length,
      (slot, from, to) => {
        spans.push([slot, from, to]);
        // Reject the longest split and backtrack to the first operator.
        return slot === 'right' && from === 8 ? undefined : from;
      }
    );
    expect(result).toEqual({ left: 0, right: 2 });
    expect(spans).toEqual([
      ['left', 0, 7],
      ['right', 8, 10],
      ['left', 0, 1],
      ['right', 2, 10],
    ]);
  });
});

function checkNaturalMeaning(source) {
  const expected = translator.toMeta(source, 'javascript');
  for (const language of naturalLanguageIds()) {
    const written = translator.translate(source, 'javascript', language);
    expect(checkText(written, language)).toEqual([]);
    expect(
      meaningDifference(expected, translator.toMeta(written, language))
    ).toBe(undefined);
  }
}

it('preserves case in distinct literal names', () => {
  checkNaturalMeaning(
    'const dog = 1; const Dog = 2; const DOG = 4; const Δ = 3; console.log(dog + Dog + DOG + Δ);'
  );
});

it('keeps a single interpolation as a conversion to text', () => {
  checkNaturalMeaning('let n = 2; const text = `${n + 3}`; console.log(text);');
});

it('expresses array growth as a statement', () => {
  checkNaturalMeaning(
    'const data = []; data.push(1 + 2); data.push(data[0]); console.log(data.length);'
  );
});

it('reads function references, nested calls and captured names in expressions', () => {
  for (const source of [
    'function compose(f, g) { return (x) => f(g(x)); } function inc(x) { return x + 1; } console.log(compose(inc, inc)(4));',
    'const add = (x, y) => x + y; const get = () => add(3, 5); console.log(get());',
    'function ping() { console.log(2); } function act(f) { f(); } act(ping);',
  ]) {
    checkNaturalMeaning(source);
  }
});

it('refuses statement closures that a single expression cannot describe', () => {
  const source =
    'function twice(f) { f(); f(); } twice(() => { console.log(1); console.log(2); });';
  expect(() => translator.translate(source, 'javascript', 'english')).toThrow(
    /statement-closure/u
  );
});

it('groups nested subscripts in both index word orders', () => {
  checkNaturalMeaning(
    'const heads = [0]; const documents = [3]; console.log(documents[heads[0]]);'
  );
});

it('reads independent Hebrew greetings and preserves quoted text', () => {
  for (const [id, source] of [
    ['hebrew', 'הדפס «שלום» ואז עבור לשורה חדשה.'],
    ['minimal-hebrew', 'אמור «שלום» בשורה אחת.'],
  ]) {
    expect(translator.translate(source, id, 'python')).toBe('print("שלום")\n');
    expect(translator.translate('print("שלום")', 'python', id)).toBe(
      `${source}\n`
    );
  }
});

it('preserves nested powers and unary minus in every natural profile', () => {
  const source =
    'const base = 2; console.log((base ** 3) ** 4); console.log(base ** (3 ** 4)); console.log(-(base ** 3)); console.log((-base) ** 3);';
  const meta = translator.toMeta(source, 'javascript');
  for (const id of naturalLanguageIds()) {
    const output = translator.fromMeta(meta, id);
    expect(
      meaningDifference(meta, translator.toMeta(output, id))
    ).toBeUndefined();
  }
});

it('keeps true division of integers distinct from truncation in every natural profile', () => {
  const source =
    'const base = 7; console.log(base / 2); console.log(Math.trunc(base / 2));';
  const meta = translator.toMeta(source, 'javascript');
  expect(
    meta.main.statements.slice(1).map((node) => node.value.operator)
  ).toEqual(['realDivide', 'divide']);
  for (const id of naturalLanguageIds()) {
    const output = translator.fromMeta(meta, id);
    expect([
      id,
      meaningDifference(meta, translator.toMeta(output, id)),
    ]).toEqual([id, undefined]);
  }
});
