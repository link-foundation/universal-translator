function sumDigits(value, base) {
  let remaining = value;
  let sum = 0;
  while (remaining > 0) {
    sum += remaining % base;
    remaining = Math.trunc(remaining / base);
  }
  return sum;
}

console.log(sumDigits(1, 10));
console.log(sumDigits(1234, 10));
console.log(sumDigits(254, 16));
console.log(sumDigits(3854, 16));
console.log(sumDigits(0, 7));
console.log(sumDigits(2147483647, 2));
console.log(sumDigits(46655, 36));
