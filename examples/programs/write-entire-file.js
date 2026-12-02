// Copy the entire input file to a new file without changing its bytes.

import { readFile, writeFile } from '../../common-library/common-library.mjs';

const contents = readFile('input.txt');
writeFile('output.txt', contents);
