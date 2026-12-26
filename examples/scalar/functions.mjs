import { readFileSync } from 'node:fs';
import { linkFields, parseLinks, references } from '../../js/src/meta/links.js';

const file = new URL('./functions.lino', import.meta.url);
const [definition, extra] = parseLinks(readFileSync(file, 'utf8'));
if (extra || definition?.id !== 'functions') {
  throw new Error('Expected the scalar functions document');
}
export default Object.fromEntries(
  [...linkFields(definition.values)].map(([id, values]) => [
    id,
    `${references(values)
      .map((line) => (line === 'blank-line' ? '' : line))
      .join('\n')}\n`,
  ])
);
