// All three errors share denominator n². Use the pairwise squared
// differences identity as an independent oracle for diversity.
const expected = [];
for (const estimates of [
  [48, 47, 51],
  [48, 47, 51, 42],
]) {
  const n = estimates.length;
  let diversity = 0;
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < i; j++) {
      diversity += (estimates[i] - estimates[j]) ** 2;
    }
  }
  const errors = estimates.map((x) => x - 49);
  expected.push(
    49,
    ...estimates,
    n * n,
    n * errors.reduce((s, x) => s + x * x, 0),
    errors.reduce((s, x) => s + x, 0) ** 2,
    diversity
  );
}
export const crowdDiversity = {
  pageid: 11501,
  revision: 418453,
  expected,
  js: `for (let n = 3; n <= 4; n++) {
 const truth = 49;
 console.log(truth);
 let data = 42514748;
 let sum = 0;
 let squares = 0;
 let error = 0;
 for (let i = 0; i < n; i++) {
  const x = data % 100;
  console.log(x);
  data = Math.trunc(data / 100);
  sum += x;
  squares += x * x;
  error += (x - truth) * (x - truth);
 }
 const bias = sum - n * truth;
 console.log(n * n);
 console.log(n * error);
 console.log(bias * bias);
 console.log(n * squares - sum * sum);
}`,
  python: `n = 3
while n <= 4:
    truth = 49
    print(truth)
    data = 48475142
    total = 0
    i = 0
    while i < n:
        x = data // 1000000
        print(x)
        total = total + x
        tail = data % 1000000
        data = tail * 100
        i = i + 1
    data = 48475142
    i = 0
    error = 0
    diversity = 0
    while i < n:
        x = data // 1000000
        tail = data % 1000000
        data = tail * 100
        diff = x - truth
        squared = diff * diff
        error = error + squared
        scaled = n * x
        distance = scaled - total
        term = distance * distance
        diversity = diversity + term
        i = i + 1
    den = n * n
    individual = error * n
    target = truth * n
    bias = target - total
    collective = bias * bias
    variance = diversity // n
    print(den)
    print(individual)
    print(collective)
    print(variance)
    n = n + 1`,
};
