function extend(text, count) {
  let result = text;
  for (let index = 0; index < count; index += 1) {
    result = `${result}0123456789abcdefgh%{}`;
  }
  return result;
}

function describeText(value, truth, real) {
  return `{'${value}|"${truth}|${real}}%\n`;
}

function asText(value) {
  return `${value}`;
}

let result = extend('', 240);
const saved = result;
const suffix = `!!${describeText(-7, true, 1.25)}`;
result = `${result}${suffix}`;
console.log(result);
console.log(saved);
console.log(extend('', 0));
console.log(asText(42));
