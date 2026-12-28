import { expect, it } from 'test-anywhere';
import { createTranslator } from '../src/index.js';

function references(text) {
  return [...text.matchAll(/alpha/gu)].slice(1).map(({ index }) => {
    const start = Buffer.byteLength(text.slice(0, index));
    return { start, end: start + 5 };
  });
}

it('locates repeated arguments in Blood and Kova output fields', () => {
  const translator = createTranslator();
  const source = [
    'function delta(a, b) { return a - b; }',
    'const label = "🍀é";',
    'const alpha = 17;',
    'console.log(delta(alpha, alpha));',
    'console.log(alpha - alpha);',
    '',
  ].join('\n');
  for (const language of ['blood', 'kova']) {
    const options = { layout: 'target' };
    const emitted = translator.translatePartial(
      source,
      'javascript',
      language,
      options
    );
    const input = emitted.text.replaceAll('\n', '\r\n');
    const result = translator.translatePartial(
      input,
      language,
      'javascript',
      options
    );
    expect(result.complete).toBe(true);
    const before = references(input);
    const after = references(result.text);
    expect(before.length).toBe(4);
    expect(after.length).toBe(4);
    for (const [i, origin] of before.entries()) {
      const matches = result.regionMap.filter(
        ({ source }) =>
          source.start === origin.start && source.end === origin.end
      );
      expect(matches.map(({ target }) => target)).toEqual([after[i]]);
    }
  }
});

it('projects embedded names after Unicode, prefixes and triple quotes', () => {
  const translator = createTranslator();
  for (const [language, input] of [
    [
      'javascript',
      'const alpha = 17;\r\nconsole.log(String.raw`🍀${alpha}.${alpha}`);\r\n',
    ],
    [
      'typescript',
      'const alpha = 17;\r\nconsole.log(String.raw`🍀\r\n${alpha}.\r\n${alpha}`);\r\n',
    ],
    [
      'nim',
      'import std/strformat\nlet alpha = 17\necho fmt("🍀\\n{alpha}.\\t{alpha}")\n',
    ],
    [
      'nim',
      'import std/strformat\nlet alpha = 17\necho fmt"🍀""{alpha}""{alpha}"\n',
    ],
    [
      'nim',
      'import std/strformat\nlet alpha = 17\necho fmt("🍀{Pick(\\"\\\\}\\", alpha)}.{alpha}")\n',
    ],
    ['python', 'alpha = 17\r\nprint(f"""🍀{alpha}.{alpha}""")\r\n'],
  ]) {
    const result = translator.translatePartial(input, language, 'javascript', {
      layout: 'target',
    });
    expect(result.complete).toBe(true);
    const after = references(result.text);
    expect(after.length).toBe(2);
    for (const [i, origin] of references(input).entries()) {
      const matches = result.regionMap.filter(
        ({ source }) =>
          source.start === origin.start && source.end === origin.end
      );
      expect(matches.map(({ target }) => target)).toEqual([after[i]]);
    }
  }
});

it('preserves conversion to text in a single arithmetic field', () => {
  const translator = createTranslator();
  const source = [
    'const h = 36;',
    'let seat = "Chum";',
    'if (h % 20 !== 0) seat = `${h % 20}`;',
    'console.log(seat);',
    '',
  ].join('\n');
  for (const language of ['bash', 'rocq']) {
    const result = translator.translate(source, 'javascript', language);
    const restored = translator.translate(result, language, 'javascript');
    expect(restored.includes('seat = `${h % 20}`')).toBe(true);
  }
});
