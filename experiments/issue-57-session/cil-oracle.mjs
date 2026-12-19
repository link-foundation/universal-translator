// Compare recognition with ILAsm without running any resulting assembly.
// ILAsm also checks references and operand ranges after parsing.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { cilSamples } from './cil-samples.mjs';

const cwd = mkdtempSync(join(tmpdir(), 'cil-syntax-'));
try {
  for (const { source, ok } of cilSamples()) {
    writeFileSync(join(cwd, 'sample.il'), source);
    const result = spawnSync(
      process.env.ILASM || 'ilasm',
      ['-dll', '-quiet', '-output=sample.dll', 'sample.il'],
      { cwd, encoding: 'utf8' }
    );
    if (result.error) {
      throw result.error;
    }
    const accepted = result.status === 0;
    console.log(
      JSON.stringify({
        source,
        ok,
        accepted,
        status: result.status,
        signal: result.signal,
        diagnostic: accepted
          ? undefined
          : (result.stdout + result.stderr).trim().slice(0, 400),
      })
    );
  }
} finally {
  rmSync(cwd, { recursive: true, force: true });
}
