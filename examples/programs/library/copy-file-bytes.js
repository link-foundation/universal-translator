import { readFileBytes, writeFileBytes } from './common-library.mjs';

const contents = readFileBytes('input.bin');
writeFileBytes('output.bin', contents);
