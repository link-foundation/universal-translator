// Texts built at run time: appended in a loop, joined, copied and returned.
function repeat(text: string, count: number): string {
  let result = '';
  for (let index = 0; index < count; index++) {
    result += text;
  }
  return result;
}

function greet(person: string): string {
  return 'Hello, ' + person + '!';
}

// A parameter is borrowed, so the text it grows into is a copy.
function shout(words: string): string {
  words = words + '!';
  return words;
}

// A literal, a variable and a parameter are returned where a built text is.
function label(fallback: string, count: number): string {
  let name = 'nothing';
  if (count > 1) {
    return 'count ' + count;
  }
  if (count > 0) {
    return name;
  }
  return fallback;
}

// Nothing is built here, so the texts stay borrowed.
function pick(text: string, count: number): string {
  if (count > 0) {
    return text;
  }
  return 'none';
}

function frame(text: string, count: number): string {
  let result = '';
  let side = repeat('-', count);
  result += side;
  result += greet(text);
  result = result + count;
  result = result + result;
  return result;
}

const first = greet('World');
const second = greet(first);
console.log(second);
console.log(greet(greet('you')));
console.log(greet('a' + 1));
console.log(repeat('ha', 5));
console.log(shout('hey'));
console.log(label('some', 2));
console.log(label('some', 1));
console.log(label('some', 0));
const word = 'kept';
console.log(pick(word, 1));
console.log(pick(word, 0));
console.log(frame('you', 2));
let line = 'a';
line = line + 'b';
line = line + line;
console.log(line);
line = 'c';
line = line + 1;
console.log(line);
let copy = second;
copy = copy + '?';
console.log(copy);
console.log(second);
const year = 2024;
const shown = '' + year;
console.log(shown);
