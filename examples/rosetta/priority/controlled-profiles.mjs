import { readFileSync } from 'node:fs';
import { parseLinks, references } from '../../../js/src/meta/links.js';

const file = new URL('./controlled-profiles.lino', import.meta.url);
const [order, extra] = parseLinks(readFileSync(file, 'utf8'));
if (extra || order.id !== 'controlled-profiles') {
  throw new Error('Expected the ordered list of controlled profiles');
}
export default references(order.values);
