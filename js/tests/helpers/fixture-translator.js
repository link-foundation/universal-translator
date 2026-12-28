import {
  createDirectionTranslator,
  createGrammarTranslator,
} from '../../src/translator.js';

const uncached = createGrammarTranslator();
let current;

// Keep only the current source language's one-input reader. A target must
// always be parsed independently, even when it matches the input verbatim.
export function fixtureTranslator(from, to) {
  if (from === to) {
    return uncached;
  }
  if (current?.from !== from) {
    current = { from, reader: createDirectionTranslator(from) };
  }
  return current.reader;
}
