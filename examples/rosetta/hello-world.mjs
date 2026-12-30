import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import greeting from './19.json' with { type: 'json' };
import lesson from './8030.json' with { type: 'json' };
import { helloLesson } from './lesson.mjs';
import { literalInputs } from './priority/supplemental.mjs';
import {
  checkedTranslation,
  javascriptEngine,
} from '../../scripts/check-rosetta.mjs';

const example = helloLesson(lesson, greeting);
export const greetings = new Map([
  ['javascript', example.source],
  ...Object.entries(example.sources),
  ...Object.entries(literalInputs(example.sources.python)),
  ...Object.entries(example.binaries).map(([language, [encoded]]) => [
    language,
    Buffer.from(encoded, 'base64'),
  ]),
]);

export function runGreeting(language, engine = javascriptEngine()) {
  const source = greetings.get(language);
  if (!source) {
    throw new Error('Choose a language from --list');
  }
  const code = checkedTranslation(engine, source, language, 'javascript');
  const output = execFileSync(process.execPath, ['--eval', code], {
    encoding: 'utf8',
  });
  if (output !== example.runs[0].stdout) {
    throw new Error(`Unexpected output from ${language}`);
  }
  return output;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [, , id = '--list', action] = process.argv;
  if (id === '--list') {
    console.log([...greetings.keys()].sort().join('\n'));
  } else if (action === '--source' && greetings.has(id)) {
    process.stdout.write(greetings.get(id));
  } else {
    process.stdout.write(runGreeting(id));
  }
}
