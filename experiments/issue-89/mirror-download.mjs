import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const run = promisify(execFile);

export async function downloadOriginal(url) {
  const { stdout } = await run(
    'curl',
    [
      '-qfsS',
      '--retry',
      '3',
      '--max-time',
      '12',
      '--max-filesize',
      '4096',
      '--',
      url,
    ],
    { encoding: 'utf8', maxBuffer: 4096 }
  );
  return stdout;
}
