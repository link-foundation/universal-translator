import { renderPlot } from './plot-svg.mjs';
// Read numerical output from any profile. Only the format and expected
// number of rows come from the registry.
import { readFileSync } from 'node:fs';
import { tasks } from './tasks.mjs';

const task = tasks.find(({ pageid }) => pageid === Number(process.argv[2]));
if (!task?.plot) {
  throw new Error('Supply a registered plot page ID');
}
const order = process.argv[3] === undefined ? 5 : Number(process.argv[3]);
process.stdout.write(renderPlot(task, readFileSync(0, 'utf8'), order));
