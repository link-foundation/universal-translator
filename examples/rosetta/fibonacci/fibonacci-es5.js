/* eslint-disable no-var -- This fixture runs on ECMAScript 5. */
function fibonacci(index) {
  if (index < 2) {
    return index;
  }
  var a = 1;
  var b = 0;
  for (var remaining = index; remaining > 1; remaining -= 1) {
    var sum = a + b;
    b = a;
    a = sum;
  }
  return a;
}

console.log(fibonacci(0));
console.log(fibonacci(1));
console.log(fibonacci(2));
console.log(fibonacci(7));
console.log(fibonacci(12));
console.log(fibonacci(20));
console.log(fibonacci(40));
