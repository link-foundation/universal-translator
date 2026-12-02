// A program whose own names are the names of the routine that prints a real
// and of what that routine works with.
function realText(number) {
  return number / 4.0;
}

const digits = 0.1;
const text = 0.2;
const huge = 1.5;
const sign = -1.25;
const mark = 3;
console.log(realText(2.5) + digits + text);
console.log(`${huge} and ${sign} and ${mark}`);
