import { createTranslator } from '../../js/src/index.js';
import { walk } from '../../js/src/meta/tree.js';
import { sourceOrigin } from '../../js/src/translation/source-origins.js';
import { readFileSync, readdirSync } from 'node:fs';
const t = createTranslator();
const types = {};
for (const name of readdirSync('examples/programs').filter((n) =>
  n.endsWith('.js')
)) {
  const text = readFileSync(`examples/programs/${name}`, 'utf8');
  try {
    const meta = t.toMeta(text, 'javascript');
    walk(meta, (item) => {
      const range = sourceOrigin(item)?.covered;
      const stats = (types[item.kind] ??= {
        total: 0,
        located: 0,
        example: '',
      });
      stats.total++;
      if (range?.length) {
        stats.located++;
        stats.example ||= Buffer.from(text)
          .subarray(range[0][0], range.at(-1)[1])
          .toString()
          .slice(0, 43);
      }
    });
  } catch (e) {
    console.log(name, e.message);
  }
}
console.log(types);
