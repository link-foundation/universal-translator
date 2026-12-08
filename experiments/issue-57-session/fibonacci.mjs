import { readFileSync } from 'node:fs';
import task from '../../examples/rosetta/1022.json' with { type: 'json' };
import { naturalLanguageIds } from '../../js/src/natural/catalog.js';
import {
  javascriptEngine,
  rustEngine,
  verifyContract,
} from '../../scripts/check-rosetta.mjs';

const rust = process.argv[2];
const engines = [javascriptEngine(), ...(rust ? [rustEngine(rust)] : [])];
const controlled = new Set(naturalLanguageIds());
const targets = Object.keys(task.sources).filter((id) => !controlled.has(id));

const nativeSources = {
  arm64: 'term.arm64',
  cil: 'Term.il',
  gas: 'term.s',
  jvm: 'Term.j',
  llvm: 'term.ll',
  nasm: 'term.asm',
  sql: 'fibonacci.sql',
};
for (const [target, file] of Object.entries(nativeSources)) {
  const source = new URL(
    `../../examples/rosetta/fibonacci/${file}`,
    import.meta.url
  );
  if (task.sources[target] !== readFileSync(source, 'utf8')) {
    throw new Error(
      `The pinned Fibonacci source for ${target} differs from ${file}`
    );
  }
}

verifyContract(
  task,
  { title: 'Fibonacci sequence' },
  engines,
  (error) => {
    console.error(error);
    process.exitCode = 1;
  },
  targets
);
if (!process.exitCode) {
  const names = engines.map(({ name }) => name).join(' and ');
  console.log(
    `${names} verified seven Fibonacci numbers in ${targets.length} independent sources and both binaries`
  );
}
