#!/usr/bin/env node
import { TextDecoder } from 'node:util';
import { readFileSync } from 'node:fs';
import { endrow } from './integer-search/text-rows.mjs';

const utf8 = process.argv[2] === '--utf8';
const tokens = readFileSync(0, 'utf8')
  .replace(/\r?\n$/u, '')
  .split(/\r?\n/u);
if (tokens.at(-1) !== String(endrow)) {
  throw new Error('Missing final row marker');
}
const text = tokens.map((token) => {
  const value = Number(token);
  if (
    !/^(?:0|[1-9]\d*)$/u.test(token) ||
    value > endrow ||
    (value >= 0xd800 && value <= 0xdfff)
  ) {
    throw new Error('Invalid Unicode scalar');
  }
  if (utf8 && value !== endrow && value > 255) {
    throw new Error('Invalid byte');
  }
  return value === endrow ? 10 : value;
});
process.stdout.write(
  utf8
    ? new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(
        Uint8Array.from(text)
      )
    : text.map((n) => String.fromCodePoint(n)).join('')
);
