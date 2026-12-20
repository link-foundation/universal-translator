import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { expect, it } from 'test-anywhere';
import {
  endrow,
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

const engine = javascriptEngine();
function display(input) {
  return spawnSync(
    process.execPath,
    [
      fileURLToPath(
        new URL('../../examples/rosetta/display-text.mjs', import.meta.url)
      ),
    ],
    { encoding: 'utf8', input }
  );
}

function check({ js, python, expected }, output) {
  const stdout = [...expected, ''].join('\n');
  const fixture = { source: js, sources: { python }, runs: [{ stdout }] };
  for (const from of ['javascript', 'python']) {
    verifySource(fixture, from, engine);
  }
  const result = display(stdout);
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
