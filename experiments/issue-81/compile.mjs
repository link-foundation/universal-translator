import { readFileSync, writeFileSync } from 'node:fs';
import { createTranslator } from '../../js/src/index.js';

const read = (file) => readFileSync(new URL(file, import.meta.url), 'utf8');
const descriptions = JSON.parse(
  read('../../dev/log/issues/79/pulls/82/issue-79.json')
).body.split('```');
const translator = createTranslator();
for (const [file, input, from, to] of [
  ['translated.hpp', read('key-path.c'), 'c', 'cpp'],
  ['pointers.cjs', read('pointers.cpp'), 'cpp', 'javascript'],
  ['zero.rs', descriptions[11], 'javascript', 'rust'],
]) {
  const result = translator.translatePartial(input, from, to, {
    fragment: true,
  });
  if (!result.complete) {
    throw new Error(JSON.stringify(result.errors));
  }
  writeFileSync(`${process.argv[2]}/${file}`, result.text);
}
