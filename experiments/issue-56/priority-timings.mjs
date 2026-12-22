// Feed the timestamped progress from successful priority jobs in sequence.
// For the original measurements run from the root with standard input from
// dev/log/issues/56/pulls/68/checks/priority-times.txt.
import { readFileSync } from 'node:fs';
const seconds = {};
let previous;
for (const line of readFileSync(0, 'utf8').split('\n')) {
  const stamp = Date.parse(line.split(' ', 1)[0]);
  if (line.includes('Running CLI comparison (rosetta-priority-')) {
    if (previous !== undefined) {
      throw new Error('Unfinished priority job');
    }
    previous = stamp;
    continue;
  }
  if (/CLI comparison \(rosetta-priority-\d+\) finished/u.test(line)) {
    if (!line.includes('(exit 0)')) {
      throw new Error(line);
    }
    previous = undefined;
    continue;
  }
  const id = line.match(/ checked \([\d.]+%\) passed (\d+) /u)?.[1];
  if (!id) {
    continue;
  }
  if (!(stamp >= previous) || Object.hasOwn(seconds, id)) {
    throw new Error(`Invalid or duplicated observation for ${id}`);
  }
  seconds[id] = Math.max(1, Math.ceil((stamp - previous) / 1000));
  previous = stamp;
}
if (previous !== undefined || !Object.keys(seconds).length) {
  throw new Error('Incomplete priority timings');
}
console.log(JSON.stringify(seconds, null, 2));
