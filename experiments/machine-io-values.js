import { readFileLines } from '../common-library/common-library.mjs';

readFileLines('input.txt');
const greeting = 'café 😀';
console.log(greeting);
console.log('NUL:\0');
const args = process.argv.slice(2);
console.log(args.length);
const amount = 2.5;
console.log(amount + 0.25);
