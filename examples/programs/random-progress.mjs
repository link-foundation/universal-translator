import { readFileSync, writeFileSync } from 'node:fs';

export function withRandomProgress(path, fixture, runProgram) {
  writeFileSync(path, '');
  const stdout = runProgram({ UT_NATIVE_RANDOM_PROGRESS: path });
  const calls = readFileSync(path, 'utf8');
  if (calls.includes('B')) {
    throw new Error('random draw bound differs from fixture');
  }
  if (calls.includes('E')) {
    throw new Error('random draw after fixture exhaustion');
  }
  if (calls !== '+'.repeat(fixture.values.length)) {
    throw new Error('program stopped with unused random draws');
  }
  return stdout;
}
