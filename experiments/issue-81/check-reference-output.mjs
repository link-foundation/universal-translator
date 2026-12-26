// Emit standalone compiler inputs for the reference-argument and C pointer
// cases. Pass an existing output directory, as in compile.mjs.
import { createTranslator } from '../../js/src/index.js';
import { writeFileSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const translator = createTranslator();
const write = (file, input) =>
  writeFileSync(join(process.argv[2], file), input);
const c = `#include <stdbool.h>\n#include <string.h>\n${readFileSync(
  new URL('key-path.c', import.meta.url),
  'utf8'
)}`;
const cpp = translator.translate(c, 'c', 'cpp');
write('translated.hpp', cpp);
const prelude = `typedef unsigned char u8;
enum { CS_INVALID_CONDITION = 255 };
struct cs_cond_tmp;
struct cs_cond_key {
  const char *name;
  u8 cmd;
  const struct cs_cond_key *children;
  u8 (*parser)(char*, struct cs_cond_tmp*);
};
`;
write('back.c', prelude + translator.translate(cpp, 'cpp', 'c'));
const script =
  'function zeroFirst(list) { list[0] = 0; } const values = [5, 6]; zeroFirst(values); console.log(values[0]);';
for (const id of ['php', 'cpp', 'swift']) {
  write(`program.${id}`, translator.translate(script, 'javascript', id));
}
