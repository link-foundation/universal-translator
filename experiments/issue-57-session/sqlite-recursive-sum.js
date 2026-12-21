function score(value) {
  if (value <= 2) {
    return 7;
  }
  return score(value - 1) + value;
}

console.log(score(5));
console.log(score(0));
console.log(score(5));
