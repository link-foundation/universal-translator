function fibonacci(index) {
  let previous = 0;
  let current = 1;
  for (let cursor = 0; cursor < index; cursor += 1) {
    const next = previous + current;
    previous = current;
    current = next;
  }
  return previous;
}

console.log(fibonacci(0));
console.log(fibonacci(1));
console.log(fibonacci(2));
console.log(fibonacci(7));
console.log(fibonacci(12));
console.log(fibonacci(20));
console.log(fibonacci(40));
