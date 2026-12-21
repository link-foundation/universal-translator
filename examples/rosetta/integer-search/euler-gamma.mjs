// The first two Euler-Maclaurin corrections at n = 32 are enough
// at five decimal places. Compute log(2) as 2 atanh(1/3).
export const eulerGamma = {
  pageid: 14019,
  revision: 420047,
  expected: [57722, 100000],
  js: `const scale = 100000000;
let harmonic = 0;
for (let index = 1; index <= 32; index++) {
  harmonic += Math.trunc(scale / index);
}
let logtwo = 0;
let term = Math.trunc(scale / 3);
let odd = 1;
while (term > 0) {
  logtwo += 2 * Math.trunc(term / odd);
  odd += 2;
  term = Math.trunc(term / 9);
}
let gamma = harmonic - 5 * logtwo;
gamma -= Math.trunc(scale / 64);
gamma += Math.trunc(scale / 12288);
console.log(Math.trunc((gamma + 500) / 1000));
console.log(100000);`,
  // A different accelerated limit: combine H(n) and H(2n) at n = 128
  // to cancel the first-order error. Sum 1/(k*2^k) for log(2).
  python: `scale = 100000000
term = scale // 2
logtwo = 0
index = 1
while term > 0:
    fraction = term // index
    logtwo = logtwo + fraction
    term = term // 2
    index = index + 1
sum = 0
k = 1
while k <= 256:
    value = scale // k
    sum = sum + value
    if k > 128:
        sum = sum + value
    k = k + 1
correction = logtwo * 9
gamma = sum - correction
rounded = gamma + 500
result = rounded // 1000
denominator = 100000
print(result)
print(denominator)`,
};
