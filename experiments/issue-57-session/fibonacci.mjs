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
