import { rewrite, text } from '../meta/tree.js';
import { inheritOrigin } from '../translation/source-origins.js';
import { characterCode } from './cpp-characters.js';

// Only materialize the count-and-character overload for portable counts
// and one-byte characters that have the same value with signed char.
function fill(value) {
  if (
    value?.kind !== 'Call' ||
    value.callee !== 'std::string' ||
    value.arguments.length !== 2
  ) {
    return;
  }
  const [count, character] = value.arguments;
  if (
    count.kind !== 'Number' ||
    count.type !== 'integer' ||
    !Number.isInteger(count.value) ||
    count.value < 0 ||
    count.value > 32767 ||
    character.kind !== 'CppCharacter'
  ) {
    return;
  }
  const byte = characterCode(character.raw);
  if (byte !== undefined) {
    return inheritOrigin(
      { ...text(String.fromCharCode(byte).repeat(count.value)), type: 'text' },
      value
    );
  }
}

export function lowerCppStrings(program, to) {
  if (to === 'cpp' || !program.imports?.includes('#include <string>')) {
    return program;
  }
  return rewrite(program, (item) => {
    if (item.kind === 'Declaration' && item.type === 'text') {
      item.value = fill(item.value) ?? item.value;
    }
    return item;
  });
}
