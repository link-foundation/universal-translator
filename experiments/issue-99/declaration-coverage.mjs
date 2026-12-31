// Follow a declaration and its implicit initialization through each profile.
import { createTranslator } from '../../js/src/index.js';
import { profileIds } from '../../scripts/parity/profiles.mjs';

const translator = createTranslator();
const source = [
  'function scaleValue(inputValue) {',
  '    const innerValue = inputValue * 2;',
  '    return innerValue;',
  '}',
  'const firstValue = 42;',
  'const lastValue = scaleValue(firstValue);',
  'console.log(lastValue);',
  '',
].join('\n');

const requested = process.argv.slice(2);
const targets = requested.length
  ? requested
  : profileIds(translator.languages());
for (const id of targets) {
  const forward = translator.translatePartial(source, 'javascript', id);
  try {
    translator.toMeta(forward.text, id);
  } catch (e) {
    console.error(id, e.message.split('\n')[0]);
    continue;
  }
  const back = translator.translatePartial(forward.text, id, 'javascript');
  console.log(id, forward.errors.length, back.errors.length);
  const peers = (pairs, i, side) =>
    pairs
      .filter((p) => p[side] === i)
      .map((p) => p[1 - side])
      .join(',');
  for (const [i, line] of forward.text.split('\n').entries()) {
    if (
      requested.length
        ? line
        : /(?:input|inner|first|last)[_-]?value/iu.test(line)
    ) {
      console.log(
        id,
        i,
        `[${peers(forward.lineMap, i, 1)}]`,
        `[${peers(back.lineMap, i, 0)}]`,
        line.trim()
      );
    }
  }
}
