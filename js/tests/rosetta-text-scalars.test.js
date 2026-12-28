import { translationOnly } from './translation-only.js';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { expect, it } from 'test-anywhere';
import {
  reverseText,
  removeEnds,
  stripControls,
  stripWhitespace,
  sortText,
} from '../../examples/rosetta/integer-search/text-scalars.mjs';
import {
  javascriptEngine,
  verifySource,
} from '../../scripts/check-rosetta.mjs';

import { endrow } from '../../examples/rosetta/integer-search/text-rows.mjs';
import {
  encodeUrl,
  decodeUrls,
} from '../../examples/rosetta/integer-search/text-urls.mjs';

import {
  countLetters,
  removeVowels,
  replaceOccurrences,
  splitRuns,
} from '../../examples/rosetta/integer-search/text-edits.mjs';

const engine = javascriptEngine();
function display(input, ...args) {
  return spawnSync(
    process.execPath,
    [
      fileURLToPath(
        new URL('../../examples/rosetta/display-text.mjs', import.meta.url)
      ),
      ...args,
    ],
    { encoding: 'utf8', input }
  );
}

function execute({ js, python, expected }) {
  const stdout = [...expected, ''].join('\n');
  const fixture = { source: js, sources: { python }, runs: [{ stdout }] };
  for (const from of ['javascript', 'python']) {
    verifySource(fixture, from, engine);
  }
  return stdout;
}

function check(task, output, ...args) {
  const input = execute(task);
  if (translationOnly) {
    return;
  }
  const result = display(input, ...args);
  expect(result.status).toBe(0);
  expect(result.stdout).toBe(output);
}

it('reverses whole scalars and removes either or both endpoints', () => {
  check(reverseText('a\n🌿🌿'), '🌿🌿\na\n');
  check(reverseText(''), '\n');
  check(removeEnds('🌿\0\u{10ffff}'), '\0\u{10ffff}\n🌿\0\n\0\n');
  check(removeEnds('🌿'), '\n\n\n');
  check(removeEnds(''), '\n\n\n');
});

it('preserves interior whitespace and distinguishes controls from extended characters', () => {
  check(stripWhitespace('\r\va\tb\f'), 'a\tb\f\n\r\va\tb\na\tb\n');
  check(stripWhitespace(' \t\n'), '\n\n\n');
  check(stripControls('🦉\x1f ~\x7f\x80'), '🦉 ~\x80\n ~\n');
  check(stripControls('\0\x7f'), '\n\n');
});

it('orders by scalar value and preserves case, whitespace and multiplicity', () => {
  check(sortText('a A🌿\ue000A'), ' AAa\ue000🌿\n');
});

it('rejects invalid scalars, unpaired surrogates and unterminated rows', () => {
  expect(() => reverseText('\ud800')).toThrow(/surrogate/u);
  if (translationOnly) {
    return;
  }
  for (const input of [
    '65',
    '',
    ...['00', '1e2', '-1', '55296', '57343', '1114113'].map(
      (s) => `${s}\n${endrow}`
    ),
  ]) {
    expect(display(input).status).not.toBe(0);
  }
});

it('escapes every non-alphanumeric UTF-8 byte, including URI punctuation', () => {
  check(
    encodeUrl("AZaz09-._~!'()* +%\0á🌿"),
    'AZaz09%2D%2E%5F%7E%21%27%28%29%2A%20%2B%25%00%C3%A1%F0%9F%8C%BF\n'
  );
});

it('decodes one level, preserving plus signs, embedded LF and empty records', () => {
  check(
    decodeUrls(['%2525', '+%0a', '', '%f0%9f%8C%BF']),
    '%25\n+\n\n\n🌿\n',
    '--utf8'
  );
  if (!translationOnly) {
    for (const bad of [256, 192, 255]) {
      expect(display(`${bad}\n${endrow}`, '--utf8').status).not.toBe(0);
    }
  }
  expect(() => decodeUrls(['broken%'])).toThrow();
  expect(() => decodeUrls(['one\ntwo'])).toThrow();
});

it('classifies ASCII letters in either case without miscounting punctuation', () => {
  expect(execute(countLetters('AaEeIiOoUu yY.1Kſ'))).toBe('10\n2\n');
  expect(execute(countLetters(''))).toBe('0\n0\n');
  check(removeVowels('AaEeIiOoUu yY.1Kſ'), ' yY.1Kſ\n');
});

it('preserves separators as data and flushes the last run', () => {
  check(splitRuns('\0\0,,  🌿🌿'), '\0\0, ,,,   , 🌿🌿\n');
  check(splitRuns(''), '\n');
});

it('replaces by occurrence number, leaving unmatched occurrences alone', () => {
  check(replaceOccurrences('abracadabra'), 'AErBcadCbFD\n');
  check(replaceOccurrences('aaaaaabbrrr'), 'ABaCDaEbrFr\n');
});
