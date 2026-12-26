import { createTranslator } from '../../js/src/index.js';
import {
  exampleParts,
  writeExamplePart,
} from '../../examples/universal-app/src/examples.js';
import { readFileSync, readdirSync } from 'node:fs';
const t = createTranslator();
for (const kind of ['Function', 'Statement', 'Expression']) {
  let passed = 0,
    failed = 0;
  for (const name of readdirSync('examples/programs').filter((n) =>
    n.endsWith('.js')
  )) {
    const meta = t.toMeta(
      readFileSync(`examples/programs/${name}`, 'utf8'),
      'javascript'
    );
    for (const part of exampleParts(meta, kind)) {
      let source;
      try {
        source = writeExamplePart(t, meta, kind, part);
        const result = t.translateFragment(source, 'javascript', 'python');
        if (!result.trim()) {
          throw new Error('Empty output');
        }
        passed++;
      } catch (e) {
        if (part.kind === 'CountingLoop') {
          console.log(source);
        }
        failed++;
        console.log(
          name,
          part.kind,
          JSON.stringify(source?.slice(-96)),
          e.message
        );
      }
    }
  }
  console.log(kind, { passed, failed });
}
