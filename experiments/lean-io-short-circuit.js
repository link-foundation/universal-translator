import { readLine } from '../common-library/common-library.mjs';

function isFirst() {
  return readLine() === 'first';
}

const shouldRead = readLine() === 'read';
console.log(shouldRead && readLine() === 'first');
console.log(!shouldRead || isFirst());
console.log(readLine());
