// Keep the source and acceptance inputs identical across the profile matrix,
// the native toolchain groups and both translators' Elixir checks.
import { createTranslator } from '../../js/src/index.js';
import { rustEngine } from '../../scripts/check-rosetta.mjs';

export const inputs = ['abc_X-7', '', 'abc!', 'abc\n', 'é'];
export const expected = [true, false, false, false, false];
export const literal = '/^[A-Za-z0-9_-]+$/u';
export const declaration = `const pattern = ${literal};`;
export const validator = `function valid(value: string): boolean {
  ${declaration}
  return pattern.test(value);
}`;

export const aliased = `function valid(value: string): boolean {
  ${declaration}
  const receiver = pattern;
  return receiver.test(value);
}`;
export const captured = `const pattern: RegExp =
  ${literal};
export function valid(value: string): boolean {
  return pattern.test(value);
}`;

const translator = process.env.UT_RUST ? null : createTranslator();
export const translate = translator
  ? (input, from, to) =>
      translator.translate(input, from, to, { allOrNothing: true })
  : rustEngine(process.env.UT_RUST).translate;

export const source = `${validator}
${inputs
  .map(
    (value) => `if (valid(${JSON.stringify(value)})) {
  console.log(1);
} else {
  console.log(0);
}`
  )
  .join('\n')}`;
export const stdout = expected.map((value) => `${Number(value)}\n`).join('');

// Compare complete programs so edits in one binding form cannot go untested.
// Most portable targets emit identical code for all three bindings.
export function validatorPrograms(target) {
  return new Set(
    [validator, captured, aliased].map((form) =>
      translate(source.replace(validator, form), 'typescript', target)
    )
  );
}
