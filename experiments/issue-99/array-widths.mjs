// Probe the shared array emitters against the repository program inventory.
import assert from 'node:assert/strict';
import { createTranslator } from '../../js/src/index.js';
import { wholePrograms } from '../../scripts/parity/programs.mjs';
import { programGaps } from '../../scripts/check-program-parity.mjs';

const programs = wholePrograms();
const targets =
  process.argv.length > 2
    ? process.argv.slice(2)
    : [
        'csharp',
        'csharp@5',
        'crystal',
        'kotlin',
        'swift',
        'swift@1',
        'vb',
        'nim',
      ];
const translator = createTranslator();
for (const target of targets) {
  const gaps = programGaps(translator, programs, [target]);
  console.log(target, programs.length, 'programs', gaps.length, 'gaps');
  assert.deepEqual(gaps, []);
}
