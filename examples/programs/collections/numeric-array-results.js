function bounds(center) {
  const ends = [center - 1, center + 1];
  return ends;
}

function weights() {
  const factors = [0.25, 0.75];
  return factors;
}

const limits = bounds(3);
const coefficients = weights();
console.log(limits[1]);
console.log(coefficients[0]);
