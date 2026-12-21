function step(remaining: number, lower: number, higher: number): number {
  if (remaining <= 0) {
    return lower;
  }
  return step(remaining - 1, higher, higher + lower);
}

function fibonacci(index: number): number {
  return step(index, 0, 1);
}

console.log(fibonacci(0));
console.log(fibonacci(1));
console.log(fibonacci(2));
console.log(fibonacci(7));
console.log(fibonacci(12));
console.log(fibonacci(20));
console.log(fibonacci(40));
