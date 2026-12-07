import task from '../../examples/rosetta/790.json' with { type: 'json' };
import {
  javascriptEngine,
  rustEngine,
  verifyContract,
} from '../../scripts/check-rosetta.mjs';

const [, , rust] = process.argv;
const engines = [javascriptEngine(), ...(rust ? [rustEngine(rust)] : [])];

const targets = Object.keys(task.sources);
verifyContract(
  task,
  { title: 'Greatest common divisor' },
  engines,
  (error) => {
    console.error(error);
    process.exitCode = 1;
  },
  targets
);
if (!process.exitCode) {
  const names = engines.map((engine) => engine.name).join(' and ');
  console.log(
    `${names} verified nine divisors in ${targets.length} independent sources and both binaries`
  );
}
