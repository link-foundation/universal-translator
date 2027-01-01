// Inspect the first unsupported operation without executing input programs.
import { readFileSync } from 'node:fs';
import { createTranslator } from '../../js/src/index.js';
import { planStream } from '../../js/src/meta/sqlite-stream.js';
import { planIntegerFlow } from '../../js/src/meta/sqlite-flow.js';
import { lowerSqlOutput } from '../../js/src/meta/sql-values.js';
import { boundedGrowth } from '../../js/src/formal/c-array-growth.js';

const translator = createTranslator();
for (const page of process.argv.slice(2)) {
  if (!/^\d+$/u.test(page)) {
    throw new RangeError('Expected a page ID');
  }
  const { source } = JSON.parse(
    readFileSync(
      new URL(`../../examples/rosetta/${page}.json`, import.meta.url),
      'utf8'
    )
  );
  const program = boundedGrowth(translator.toMeta(source, 'javascript'), false);
  console.error('Page', page);
  const report = (error) =>
    console.error(error.stack.split('\n').slice(0, 5).join('\n'));
  const signatures = program.functions.map(
    (fn) =>
      `${fn.name}(${fn.parameters.map((p) => p.type).join(',')})->${fn.returnType}`
  );
  const lowered = lowerSqlOutput(program, 'sql', report);
  const stream = planStream(program);
  const integer = planIntegerFlow(lowered, { onRejection: report });
  console.log(
    page,
    stream ? 'stream' : integer ? 'flow' : 'other',
    signatures.join(' ')
  );
}
