// Real array values retain their fractional part when stored and read.
const measurements = [1.0, 2.5];
measurements[0] = measurements[0] + 2.75;
measurements[1] = -40.5;
console.log(measurements.length);
console.log(measurements[0]);
console.log(measurements[1]);
