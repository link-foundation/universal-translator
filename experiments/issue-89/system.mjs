import { readFileSync } from 'node:fs';
import { checkEquivalence, createTranslator } from '../../js/src/index.js';
const t = createTranslator();
for (const task of ['concurrent-computing', 'sockets']) {
  const source = readFileSync(
    `examples/programs/objects-and-concurrency/${task}.py`,
    'utf8'
  );
  for (const to of process.argv.slice(2)) {
    let translation;
    try {
      translation = t.translate(source, 'python', to);
      const result = checkEquivalence(t, {
        source,
        from: 'python',
        to,
        translation,
      });
      console.log(
        task,
        to,
        result.equivalent,
        JSON.stringify(result.differences[0])?.slice(0, 120) ?? '',
        `\n${translation}`
      );
    } catch (e) {
      console.log(
        task,
        to,
        'failed',
        e.message.slice(0, 155),
        `\n${translation ?? ''}`
      );
    }
  }
}
