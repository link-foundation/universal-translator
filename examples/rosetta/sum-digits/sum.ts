function digitSum(current: number, radix: number): number {
  let total = 0;
  while (current > 0) {
    const digit = current % radix;
    total = total + digit;
    current = (current - digit) / radix;
  }
  return total;
}

console.log(digitSum(1, 10));
console.log(digitSum(1234, 10));
console.log(digitSum(254, 16));
console.log(digitSum(3854, 16));
console.log(digitSum(0, 7));
console.log(digitSum(2147483647, 2));
console.log(digitSum(46655, 36));
