#!/usr/bin/env node
import { readFileSync } from 'node:fs';
import { endrow } from './integer-search/text-scalars.mjs';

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
  return value === endrow ? '\n' : String.fromCodePoint(value);
});
process.stdout.write(text.join(''));
