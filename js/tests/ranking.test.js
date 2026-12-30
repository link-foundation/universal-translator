// Ranking of candidate translations by frequency and round trip, as truth
// values of relative meta logic, and the imprecision a meta program
// records. The Rust twin is rust/tests/ranking.rs.
import { describe, expect, it } from 'test-anywhere';

import { runCli } from '../../bin/universal-translator.js';
import {
  createTranslator,
  formatMeta,
  rankProse,
  readProse,
  translate,
  translateCandidates,
  translatePartial,
} from '../src/index.js';
import { markImprecision } from '../src/meta/imprecision.js';
import {
  priors,
  product,
  similarity,
  truth,
} from '../src/natural/probability.js';

function cli(argv, input = '') {
  const output = [];
  const status = runCli(argv, {
    read: () => input,
    write: (text) => output.push(text),
    stdout: (text) => output.push(text),
    stderr: () => {},
  });
  return { status, output: output.join('') };
}

const { toMeta } = createTranslator();

const greeting = 'Привет мир. Как дела?\n';

describe('probabilities', () => {
  it('keeps truth values on a grid of six decimals in [0, 1]', () => {
    expect(truth(1 / 3)).toBe(0.333333);
    expect(truth(2 / 3)).toBe(0.666667);
    expect(truth(1.5)).toBe(1);
    expect(truth(-1)).toBe(0);
    expect(truth(Number.NaN)).toBe(0.5);
  });

  it('combines independent values by their product', () => {
    expect(product([])).toBe(1);
    expect(product([0.5, 0.5])).toBe(0.25);
    expect(product([2 / 3, 2 / 3])).toBe(0.444445);
  });

  it('gives the most frequent reading the largest prior', () => {
    expect(priors(1)).toEqual([1]);
    expect(priors(2)).toEqual([0.666667, 0.333333]);
    expect(priors(3)).toEqual([0.545455, 0.272727, 0.181818]);
  });

  it('measures what survives a round trip in order', () => {
    expect(similarity([], [])).toBe(1);
    expect(similarity(['a', 'b', 'c'], ['a', 'b', 'c'])).toBe(1);
    expect(similarity(['a', 'b', 'c', 'd'], ['a', 'x', 'c', 'd'])).toBe(0.75);
    expect(similarity(['a', 'b'], [])).toBe(0);
  });
});

describe('ranking', () => {
  it('ranks the readings of prose, the default first', () => {
    const ranked = rankProse('Привет мир. Как дела?', {
      from: 'russian',
      to: 'english',
    });
    expect(ranked[0]).toEqual({
      text: 'Hello world. How do?',
      probability: 0.409992,
      frequency: 0.409992,
      roundTrip: 1,
    });
    expect(ranked.map(({ text }) => text)).toContain('Hello peace. How do?');
    const probabilities = ranked.map(({ probability }) => probability);
    expect(probabilities).toEqual([...probabilities].sort((a, b) => b - a));
    expect(new Set(ranked.map(({ text }) => text)).size).toBe(ranked.length);
  });

  it('uses observed noun readings and reports the same prior in meta', () => {
    const expected = [
      {
        text: 'world',
        probability: 0.922481,
        frequency: 0.922481,
        roundTrip: 1,
      },
      { text: 'peace', probability: 0, frequency: 0.077519, roundTrip: 0 },
    ];
    for (const form of ['мир', 'мира', 'миру', 'миром', 'мире']) {
      expect(rankProse(form, { from: 'russian', to: 'english' })).toEqual(
        expected
      );
      const [word] = readProse(form, 'russian').sentences[0].words;
      expect([word.concept, word.alternatives, word.probability]).toEqual([
        'world',
        2,
        0.922481,
      ]);
    }
    expect(
      rankProse('строка', { from: 'russian', to: 'english' })[0].frequency
    ).toBe(0.666667);
  });

  it('uses measured lexical priors in both directions and records the winning concept', () => {
    for (const [form, concept, first, second, frequency] of [
      ['work', 'job', 'работа', 'работать', 0.706667],
      ['beginning', 'beginning', 'начало', 'начинать', 0.777778],
      ['спасибо', 'thank-you', 'thank you', 'thanks', 0.507692],
      ['благодарю', 'thank-you', 'thank you', 'thanks', 0.507692],
      ['хорошо', 'well', 'well', 'okay', 0.927273],
      ['хранить', 'keep', 'keep', 'to store', 0.6],
    ]) {
      const [from, to] = /^[a-z]/u.test(form)
        ? ['english', 'russian']
        : ['russian', 'english'];
      expect(rankProse(form, { from, to })).toEqual([
        { text: first, frequency, probability: frequency, roundTrip: 1 },
        {
          text: second,
          frequency: truth(1 - frequency),
          probability: 0,
          roundTrip: 0,
        },
      ]);
      const [word] = readProse(form, from).sentences[0].words;
      expect([word.concept, word.probability]).toEqual([concept, frequency]);
    }
  });

  it('keeps prose in its own language as it is', () => {
    expect(
      rankProse('Hello world', { from: 'english', to: 'english' })
    ).toEqual([
      { text: 'Hello world', probability: 1, frequency: 1, roundTrip: 1 },
    ]);
  });

  it('makes the most probable candidate the default translation', () => {
    const candidates = translateCandidates(greeting, 'russian', 'english');
    expect(candidates[0].text).toBe(
      translatePartial(greeting, 'russian', 'english').text
    );
    expect(candidates[0].text).toBe('Hello world. How do?\n');
    expect(candidates.length).toBeGreaterThan(1);
    expect(candidates[0].coverage).toBe(1);
  });

  it('ranks the comments of a program', () => {
    const source = '# say hello to the world\nx = 1\nprint(x)\n';
    const options = { commentLanguage: 'russian' };
    const [best] = translateCandidates(source, 'python', 'python', options);
    expect(best.text).toBe(translate(source, 'python', 'python', options));
    expect(best.frequency).toBe(1);
    expect(best.roundTrip).toBeLessThan(1);
  });

  it('scores code without prose by its coverage', () => {
    expect(
      translateCandidates('x = 1\nprint(x)\n', 'python', 'javascript')
    ).toEqual([
      {
        text: 'const x = 1;\nconsole.log(x);\n',
        probability: 1,
        frequency: 1,
        roundTrip: 1,
        coverage: 1,
      },
    ]);
    const [partial] = translateCandidates(
      'x = 1\nfoo bar baz\n',
      'python',
      'javascript'
    );
    expect(partial.coverage).toBe(0.5);
    expect(partial.probability).toBe(0.5);
  });

  it('prints the candidates on the command line', () => {
    const { status, output } = cli(
      ['translate', 'russian', 'english', '-', '--candidates'],
      greeting
    );
    expect(status).toBe(0);
    expect(output.split('\n')[0]).toBe("(text 'Hello world. How do?");
    expect(output).toContain(
      "') (probability 0.409992) (frequency 0.409992) (roundTrip 1) (coverage 1)\n"
    );
    expect(output).toContain("(text 'Hello peace. How do?");
  });
});

describe('imprecision', () => {
  it('marks the ambiguous and the untranslated words of prose', () => {
    const [how, is, x] = readProse('how is x?').sentences[0].words;
    expect(how).toEqual({
      kind: 'Word',
      text: 'how',
      concept: 'how',
      part: 'interrogative',
      imprecision: 'ambiguous',
      alternatives: 2,
      probability: 0.666667,
    });
    expect(is.alternatives).toBe(3);
    expect(is.probability).toBe(0.545455);
    expect(x).toEqual({ kind: 'Word', text: 'x', imprecision: 'untranslated' });
  });

  it('marks wide integers read as floating-point numbers', () => {
    const source =
      'const x = 12345678901234567890;\nconst y = 1.5;\nconst z = 3;\n';
    const text = formatMeta(toMeta(source, 'javascript'));
    expect(text).toContain(
      'number 12345678901234567000 (imprecision rounded) (type integer)'
    );
    expect(text).toContain('number 1.5 (type real)\n');
    expect(text).toContain('number 3 (type integer)\n');
  });

  it('keeps exact Python integers in the meta program', () => {
    const text = formatMeta(toMeta('x = 12345678901234567890\n', 'python'));
    expect(text).toContain('number 12345678901234567890 (type integer)\n');
  });

  it('preserves existing text annotations while marking nested integers', () => {
    const number = { kind: 'Number', type: 'integer', value: 1.5 };
    const source = {
      kind: 'ArrayLiteral',
      items: [
        { ...number, imprecision: '' },
        { ...number, imprecision: 'ambiguous' },
        number,
        { ...number, value: -Number.MAX_SAFE_INTEGER },
        { ...number, value: -Number.MAX_SAFE_INTEGER - 1 },
        { ...number, value: '9007199254740993' },
      ],
    };
    expect(markImprecision(source).items.map((n) => n.imprecision)).toEqual([
      '',
      'ambiguous',
      'truncated',
      undefined,
      'rounded',
      undefined,
    ]);
    expect(number.imprecision).toBeUndefined();
  });

  it('marks a number with a fraction typed as an integer', () => {
    const marked = markImprecision({
      kind: 'Number',
      value: 1.5,
      type: 'integer',
    });
    expect(marked.imprecision).toBe('truncated');
  });

  it('indents meta attributes on request', () => {
    const { output } = cli(['meta', 'python', '-', '--nested'], 'print(1)');
    expect(output).toContain('call print-line\n          library standard');
  });

  it('shows imprecision in the meta program and not in a translation', () => {
    const source = '// how is x?\nlet x = 1.5;\nconsole.log(x);\n';
    const { output } = cli(['meta', 'javascript', '-'], source);
    expect(output).toContain(
      'word how (alternatives 2) (concept how) (imprecision ambiguous) (part interrogative) (probability 0.666667)'
    );
    expect(output).toContain('word x (imprecision untranslated)');
    const json = JSON.parse(
      cli(['meta', 'javascript', '-', '--json'], source).output
    );
    expect(JSON.stringify(json)).toContain('"type":"real"');
    expect(JSON.stringify(json)).not.toContain('"imprecision":"truncated"');
    const python = translate(source, 'javascript', 'python');
    expect(python).not.toContain('imprecision');
    expect(python).toContain('x = 1.5');
  });
});
