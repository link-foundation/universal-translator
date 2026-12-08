import { observeProgram } from '../../examples/programs/verify-native.mjs';
import {
  assertBehavior,
  javascriptEngine,
  rustEngine,
} from '../../scripts/check-rosetta.mjs';

const source = `function record() {
  console.log(7);
  return 9;
}

function signal() {
  record();
  // The recorded result is discarded.
}

signal();
`;
const implicit = `def value(number)
  number + 2
  # Ruby returns the final expression.
end

puts value(5)
`;
const cli = process.argv[2];
const engines = [javascriptEngine(), ...(cli ? [rustEngine(cli)] : [])];
const runs = [{ stdout: '7\n' }];
assertBehavior(observeProgram, implicit, 'ruby', runs);
const output = `def record_line(value)
  puts value
end

def record_text(value)
  print(value)
end

record_line("newline")
record_text("text")
`;
const outputRuns = [{ stdout: 'newline\ntext' }];
assertBehavior(observeProgram, output, 'ruby', outputRuns);
assertBehavior(
  observeProgram,
  `${output}\nraise 'unexpected result' unless record_line("check").nil? && record_text("").nil?\n`,
  'ruby',
  [{ stdout: 'newline\ntextcheck\n' }]
);
for (const engine of engines) {
  const ruby = engine.translate(source, 'javascript', 'ruby');
  engine.assertMeaning(source, ruby, 'javascript', 'ruby');
  assertBehavior(
    observeProgram,
    `${ruby}\nraise 'unexpected result' unless signal().nil?\n`,
    'ruby',
    [{ stdout: '7\n7\n' }]
  );
  const lifted = engine.translate(implicit, 'ruby', 'javascript');
  engine.assertMeaning(implicit, lifted, 'ruby', 'javascript');
  assertBehavior(observeProgram, lifted, 'javascript', runs);
  const outputEffects = engine.translate(output, 'ruby', 'javascript');
  engine.assertMeaning(output, outputEffects, 'ruby', 'javascript');
  assertBehavior(observeProgram, outputEffects, 'javascript', outputRuns);
  console.log(
    `PASS ${engine.name} Ruby explicit nil, implicit values and output-only returns`
  );
}
