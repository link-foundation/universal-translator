import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createTranslator } from '../../js/src/index.js';
import { meaningDifference } from '../../js/src/meta/tree.js';
const translator = createTranslator();
for (const [test, source] of Object.entries({
  filled:
    'const measurements = Array(3).fill(1.25);\nconsole.log(measurements[2]);\n',
  mixed:
    'const start = 2;\nconst measurements = [start, 1.25];\nmeasurements[0] = start;\nconsole.log(measurements[0]);\n',
  updated:
    'const measurements = [1, 2];\nmeasurements[0] = 1.25;\nconsole.log(measurements[0]);\n',
})) {
  const meta = translator.toMeta(source, 'javascript');
  console.log(
    test,
    JSON.stringify(
      meta.main.statements.find((s) => s.name === 'measurements')?.value
    )
  );
  try {
    const written = translator.fromMeta(meta, 'bash');
    const back = translator.toMeta(written, 'bash');
    assert.equal(meaningDifference(meta, back), undefined);
    const stdout = execFileSync('bash', ['-eu'], {
      input: written,
      encoding: 'utf8',
    });
    assert.equal(stdout, test === 'mixed' ? '2\n' : '1.25\n');
    console.log(written, 'read back', stdout);
  } catch (e) {
    console.log(test, e.message);
    process.exitCode = 1;
  }
}
