import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { it } from 'test-anywhere';
import {
  javascriptEngine,
  verifySource,
} from '../../scripts/check-rosetta.mjs';
import { priorityLanguages } from '../../scripts/rosetta-coverage.mjs';

for (const page of [5191, 10848]) {
  it(`preserves whole UTF-8 files including line endings and NUL on page ${page}`, async () => {
    const fixture = JSON.parse(
      await readFile(
        new URL(`../../examples/rosetta/${page}.json`, import.meta.url),
        'utf8'
      )
    );
    const engine = javascriptEngine();
    for (const language of priorityLanguages) {
      verifySource(fixture, language, engine);
    }
    for (const target of [
      'go',
      'javascript@es5',
      'c',
      'cpp',
      'php',
      'perl',
      'java',
      'java@1.4',
    ]) {
      const translated = engine.translate(fixture.source, 'javascript', target);
      if (target === 'c' && page === 5191) {
        // The C binding encodes NUL internally. printf would leak its sentinel.
        assert.match(translated, /print_line\(text\)/u);
      }
      engine.assertMeaning(fixture.source, translated, 'javascript', target);
    }
  });
}

it('reverses alternate words using character reads and recursive calls', async () => {
  const fixture = JSON.parse(
    await readFile(
      new URL('../../examples/rosetta/8013.json', import.meta.url),
      'utf8'
    )
  );
  const engine = javascriptEngine();
  for (const language of priorityLanguages) {
    verifySource(fixture, language, engine);
    const program = engine.translate(fixture.source, 'javascript', language);
    assert.match(
      program,
      /(?:read_character|readCharacter|utReadCharacter)\(\)/u
    );
    assert.doesNotMatch(program, /(?:read_line|readLine|utReadLine)\(\)/u);
  }
});

for (const [page, output] of [
  [272, '-1\n0\n1\n'],
  [451, 'kept\n'],
  [7032, 'one\n  two\n\nthree\n'],
  [7414, 'started\n'],
  [634, 'π\nShe said "yes"\na\\nb\none\ntwo\nitem: π\n'],
  [2312, 'count\n4\n5\n5\n4\n'],
  [2330, '1\n0\n0\n1\n'],
]) {
  it(`preserves the language basics on page ${page} in all four inputs`, async () => {
    const fixture = JSON.parse(
      await readFile(
        new URL(`../../examples/rosetta/${page}.json`, import.meta.url),
        'utf8'
      )
    );
    assert.deepEqual(fixture.runs, [{ stdout: output }]);
    const engine = javascriptEngine();
    for (const language of priorityLanguages) {
      verifySource(fixture, language, engine);
    }
  });
}

it('preserves empty arguments and the option terminator on page 403', async () => {
  const fixture = JSON.parse(
    await readFile(
      new URL('../../examples/rosetta/403.json', import.meta.url),
      'utf8'
    )
  );
  const engine = javascriptEngine();
  for (const language of priorityLanguages) {
    verifySource(fixture, language, engine);
  }
  for (const { args, stdout } of fixture.runs) {
    assert.equal(stdout, args.map((value) => `${value}\n`).join(''));
  }
  assert.ok(
    fixture.runs.some(({ args }) => args.includes('') && args.includes('--'))
  );
});

it('copies UTF-8 stdin without appending a newline or stopping at NUL on page 12142', async () => {
  const fixture = JSON.parse(
    await readFile(
      new URL('../../examples/rosetta/12142.json', import.meta.url),
      'utf8'
    )
  );
  const engine = javascriptEngine();
  assert.ok(
    fixture.runs.some(({ input }) => input.startsWith('\0') && input.length > 1)
  );
  for (const { input, stdout } of fixture.runs) {
    assert.equal(stdout, input);
  }
  for (const language of priorityLanguages) {
    verifySource(fixture, language, engine);
  }
});
