import { readFileSync } from 'node:fs';
import { parseLinks, references } from '../../../js/src/meta/links.js';

// Keep both sets in fixture order so their historical digests stay valid.
function profiles(name) {
  const file = new URL(`./${name}.lino`, import.meta.url);
  const [order, extra] = parseLinks(readFileSync(file, 'utf8'));
  if (extra || order?.id !== name) {
    throw new Error(`Expected the ordered list of ${name}`);
  }
  return references(order.values);
}

export const formalProfiles = profiles('formal-profiles');
export default profiles('controlled-profiles');
