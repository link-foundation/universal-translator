// Print each line of a UTF-8 file.

import { readFileLines } from '../../common-library/common-library.mjs';

const lines = readFileLines('input.txt');
for (const line of lines) {
  console.log(line);
}
