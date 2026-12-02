import { readLine } from '../common-library/common-library.mjs';

console.log('prompt');
while (readLine() === 'more') {
  console.log('loop');
}
if (readLine() === 'yes') {
  console.log('yes');
} else if (readLine() === 'maybe') {
  console.log('maybe');
}
readLine();
console.log(readLine());
for (const argument of process.argv.slice(2)) {
  console.log(argument);
}
