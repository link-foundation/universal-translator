import { readFileSync } from 'node:fs';
import { expect, it } from 'test-anywhere';
import { createTranslator } from '../src/index.js';

const translator = createTranslator();
const source = readFileSync(
  new URL(
    '../../examples/programs/translated/loops-foreach/loops-foreach.sh',
    import.meta.url
  ),
  'utf8'
);

it('uses each controlled language label in the Bash example title', () => {
  const meta = translator.toMeta(source, 'bash');
  for (const { id, label } of translator.naturalLanguages()) {
    const words = translator.fromMeta(meta, id, { from: 'bash' });
    expect(words).toContain(`Loops/Foreach in ${label}:`);
  }
  const words = translator.translate(source, 'bash', 'spanish');
  expect(words).toContain('Nota: Loops/Foreach in Spanish:');
  expect(translator.translate(words, 'spanish', 'english')).toContain(
    'Loops/Foreach in English:'
  );
  expect(translator.translate(words, 'spanish', 'python')).toContain(
    'Loops/Foreach in Python:'
  );
});

it('honors the mode and keeps a title intact when the original language is unknown', () => {
  const literal = translator.translate(source, 'bash', 'spanish', {
    mode: 'literal',
  });
  expect(literal).toContain('Loops/Foreach in Bash:');
  expect(
    translator.fromMeta(translator.toMeta(source, 'bash'), 'spanish')
  ).toBe(literal);
  const stripped = translator.translate(source, 'bash', 'spanish', {
    mode: 'same-effect',
  });
  expect(stripped).not.toContain('Loops/Foreach');
  expect(stripped).toContain('Crear números');
});

it('distinguishes self-references from comparisons, longer names and output text', () => {
  const code = `// Language: JavaScript
// In  JavaScript, compare with JavaScript and code in JavaScriptCore.
console.log("in JavaScript");`;
  const words = translator.translate(code, 'javascript@es5', 'spanish');
  expect(words).toContain('Language: Spanish');
  expect(words).toContain(
    'In  Spanish, compare with JavaScript and code in JavaScriptCore.'
  );
  expect(words).toContain('«in JavaScript»');
  expect(
    translator.translateFragment(
      '// Program in C, also in C++ and in C#\n',
      'c',
      'english'
    )
  ).toContain('Program in English, also in C++ and in C#');
});
