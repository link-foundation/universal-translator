// Compile separate Dart libraries together, then invoke each original main
// in a fresh VM with the fixture's own working directory and arguments.
import { copyFileSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { run } from '../../examples/programs/native-process.mjs';
import { checkBatches, checkNativeBatch } from './typed-batches.mjs';

const cwd = mkdtempSync(join(tmpdir(), 'ut-dart-'));
let verified = 0;
try {
  copyFileSync(
    'common-library/common_library.dart',
    join(cwd, 'common_library.dart')
  );
  checkBatches(['dart'], 64, (batch) => {
    const imports = ["import 'dart:io';"];
    const cases = [];
    for (const {
      entry: { pageid },
      source,
    } of batch) {
      const name = `page${pageid}`;
      writeFileSync(join(cwd, `${name}.dart`), source);
      imports.push(`import '${name}.dart' as ${name};`);
      const args = source.includes('void main(List<String>') ? 'args' : '';
      cases.push(`case '${pageid}': ${name}.main(${args}); return;`);
    }
    writeFileSync(
      join(cwd, 'driver.dart'),
      [
        ...imports,
        'void main(List<String> args) {',
        "switch (Platform.environment['UT_PAGE_ID']) {",
        ...cases,
        "default: throw ArgumentError('unknown page');",
        '}',
        '}',
        '',
      ].join('\n')
    );
    const kernel = join(cwd, 'driver.dill');
    run('dart', ['compile', 'kernel', '-o', kernel, 'driver.dart'], { cwd });
    verified += checkNativeBatch(batch, 'dart', 'dart', [kernel]);
    console.log('Verified', verified);
  });
} finally {
  rmSync(cwd, { recursive: true, force: true });
}
