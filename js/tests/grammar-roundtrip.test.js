import { readFileSync } from 'node:fs';
import { expect, it } from 'test-anywhere';
import {
  createGrammarRoundTrip,
  reconstructConcrete,
  roundTripGrammars,
} from '../src/grammar/index.js';

const descriptors = JSON.parse(
  readFileSync(
    new URL('../../data/grammar-interchange.json', import.meta.url),
    'utf8'
  )
).map((fixture) => ({
  ...fixture,
  language: 'greeting',
  id: fixture.format,
  revision: 'v1',
}));

it('replays PEG, ANTLR and Tree-sitter alongside all interchange fixtures', () => {
  const source = 'hello мир';
  const { syntax, links } = roundTripGrammars(descriptors, source);
  expect(links.size).toBe(descriptors.length);
  expect(reconstructConcrete(syntax)).toBe(source);
  expect(syntax.end).toBe(12);
  for (const [index, descriptor] of descriptors.entries()) {
    const view = syntax.readings[index];
    expect(view.grammar[0].id).toBe(descriptor.id);
    expect(view.grammar[0].revision).toBe('v1');
    expect(reconstructConcrete(view)).toBe(source);
    expect(syntax.productions.some((p) => p.reading === index)).toBe(true);
    for (const fragment of syntax.children) {
      const leaf = view.children[fragment.leaves[index]];
      expect(leaf.start <= fragment.start && fragment.end <= leaf.end).toBe(
        true
      );
    }
  }
});

it('preserves differing token boundaries and refuses rejected parses', () => {
  const whole = {
    id: 'whole',
    language: 'greeting',
    format: 'ebnf',
    source: 'start = "hello мир" ;',
  };
  const split = descriptors.find(({ id }) => id === 'ebnf');
  const { syntax } = roundTripGrammars([whole, split], 'hello мир');
  expect(syntax.children.map(({ leaves }) => leaves)).toEqual([
    [0, 0],
    [0, 1],
    [0, 2],
  ]);
  expect(() => roundTripGrammars([whole], 'bye мир')).toThrow();
  expect(() => roundTripGrammars([whole, whole], 'hello мир')).toThrow(
    /Duplicate grammar source/u
  );
});

it('replays PEG.js via Links together with ANTLR and Tree-sitter', async () => {
  const { importPegjsGrammar } =
    await import('../../scripts/pegjs-grammar.mjs');
  const { links, diagnostics } = importPegjsGrammar('start = "hello мир"');
  expect(diagnostics.actions).toEqual([]);
  const peg = {
    id: 'pegjs',
    language: 'greeting',
    format: 'links',
    source: links,
  };
  const peers = descriptors.filter(({ id }) =>
    ['antlr', 'tree-sitter-json'].includes(id)
  );
  const { syntax } = roundTripGrammars([peg, ...peers], 'hello мир');
  expect(syntax.readings.length).toBe(3);
  expect(reconstructConcrete(syntax)).toBe('hello мир');
});

it('separates languages and editions even for identical grammar text', () => {
  const first = { ...descriptors[0], edition: '2026', url: 'fixture.g' };
  const second = { ...first, id: 'alternate' };
  const { syntax } = roundTripGrammars([first, second], 'hello мир');
  expect(syntax.edition).toBe('2026');
  expect(syntax.readings[1].grammar[0].url).toBe(first.url);
  for (const change of [{ language: 'other' }, { edition: '' }]) {
    expect(() =>
      roundTripGrammars([first, { ...second, ...change }], 'hello мир')
    ).toThrow(/same language and edition/u);
  }
});

it('records rejected grammar alternatives separately from semantic failures', async () => {
  const { replaySource, prepareReplay } =
    await import('../../experiments/issue-57-session/replay-catalog.mjs');
  const { javascriptEngine } = await import('../../scripts/check-rosetta.mjs');
  const source = 'console.log(1);';
  const descriptor = {
    id: 'whole',
    language: 'javascript',
    format: 'ebnf',
    source: 'start = "console.log(1);" ;',
  };
  const split = {
    ...descriptor,
    id: 'split',
    source: 'start = "console.log(", "1", ");" ;',
  };
  const other = {
    ...descriptor,
    id: 'rejected',
    source: 'start = "different" ;',
  };
  const engine = javascriptEngine();
  const parsers = prepareReplay([descriptor, split, other]);
  const syntax = parsers(source);
  expect(syntax.equivalent).toBeUndefined();
  expect(syntax.accepted).toEqual(['whole', 'split']);
  expect(syntax.fragments).toBe(3);
  expect(parsers('different').accepted).toEqual(['rejected']);
  const result = replaySource(source, [descriptor, split, other], engine);
  expect(result.accepted).toEqual(['whole', 'split']);
  expect(result.fragments).toBe(3);
  expect(result.equivalent).toBe(true);
  expect(Object.keys(result.rejected)).toEqual(['rejected']);
  expect(replaySource(source, [other], engine).equivalent).toBeUndefined();
  const mismatch = replaySource(source, [split], {
    ...engine,
    translate: () => 'console.log(2);',
  });
  expect(mismatch.equivalent).toBe(false);
  expect(mismatch.diagnostic.length > 0).toBe(true);
  for (const change of [
    { id: 'whole' },
    { edition: 'es5' },
    { language: 'python' },
  ]) {
    expect(() =>
      replaySource(source, [descriptor, { ...split, ...change }], engine)
    ).toThrow(/distinct grammars/u);
  }
});

it('locates rejected tokens separately in each successful concrete reading', async () => {
  const { prepareReplay } =
    await import('../../experiments/issue-57-session/replay-catalog.mjs');
  const parse = prepareReplay([
    { id: 'flat', language: 'demo', format: 'ebnf', source: 'start = "🌿^" ;' },
    {
      id: 'pair',
      language: 'demo',
      format: 'ebnf',
      source: 'start = "🌿", mark ; mark = "^" ;',
    },
    { id: 'other', language: 'demo', format: 'ebnf', source: 'start = "🌿" ;' },
  ]);
  const span = { unit: 'utf8', start: 4, end: 5 };
  expect(parse('🌿^', span).enclosingRules).toEqual({
    flat: ['start'],
    pair: ['start', 'mark'],
  });
  expect(parse('🌿^').enclosingRules).toBeUndefined();
  expect(parse('!', span).enclosingRules).toBeUndefined();
  for (const change of [
    { unit: 'utf16' },
    { start: 1 },
    { start: 5 },
    { end: 6 },
  ]) {
    expect(() => parse('🌿^', { ...span, ...change })).toThrow(/byte range/u);
  }
});

it('reuses compiled grammar pairs without sharing parse results or state', () => {
  const inputs = [
    {
      id: 'letters',
      language: 'demo',
      format: 'ebnf',
      source: 'start = "hello" | "world" ;',
    },
  ];
  const parse = createGrammarRoundTrip(inputs);
  const first = parse('hello');
  first.links.clear();
  first.syntax.readings[0].grammar[0].id = 'changed';
  first.syntax.readings[0].children.length = 0;
  expect(() => parse('123')).toThrow();
  expect(parse('world')).toEqual(roundTripGrammars(inputs, 'world'));
  expect(parse('hello')).toEqual(roundTripGrammars(inputs, 'hello'));
  expect(() =>
    createGrammarRoundTrip(inputs, { stepLimit: 1 })('world')
  ).toThrow();
});
