import { readFileSync } from 'node:fs';
import { createTranslator } from '../../js/src/index.js';

const read = (file) => readFileSync(new URL(file, import.meta.url), 'utf8');
const descriptions = JSON.parse(
  read('../../dev/log/issues/79/pulls/82/issue-79.json')
).body.split('```');
const translator = createTranslator({
  trace(stage, value) {
    if (process.env.DEBUG && ['typed', 'adapted'].includes(stage)) {
      console.log(stage, JSON.stringify(value));
    }
  },
});
for (const [source, from, to] of [
  [read('key-path.c'), 'c', 'cpp'],
  [read('pointers.cpp'), 'cpp', 'javascript'],
  [descriptions[1], 'python', 'javascript'],
  [descriptions[3], 'python', 'javascript'],
  [descriptions[7], 'rust', 'javascript'],
  [descriptions[11], 'javascript', 'rust'],
]) {
  console.log(from, '->', to, source);
  try {
    console.log(translator.translate(source, from, to));
  } catch (error) {
    console.log(error.message);
  }
}
