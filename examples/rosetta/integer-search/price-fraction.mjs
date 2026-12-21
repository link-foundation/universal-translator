// Input samples enumerate every whole cent in the closed interval
// and also check both sides of the first jump at 0.060.
const prices = [
  10, 18, 26, 32, 38, 44, 50, 54, 58, 62, 66, 70, 74, 78, 82, 86, 90, 94, 98,
  100,
];

export const priceFraction = {
  pageid: 4140,
  revision: 419947,
  expected: [
    ...prices.flatMap((price, i) => Array(i === 0 ? 6 : 5).fill(price)),
    10,
    18,
  ],
  js: `function price(mills) {
  let band = 0;
  if (mills > 59) {
    band = Math.trunc((mills - 10) / 50);
  }
  let scaled = 10 + 8 * band;
  if (band > 2) {
    scaled = 26 + 6 * (band - 2);
  }
  if (band > 6) {
    scaled = 50 + 4 * (band - 6);
  }
  if (scaled > 100) {
    scaled = 100;
  }
  return scaled;
}
for (let sample = 0; sample < 103; sample++) {
  let value = 10 * sample;
  if (sample === 101) {
    value = 59;
  }
  if (sample === 102) {
    value = 61;
  }
  console.log(price(value));
}`,
  python: `index = 0
while index < 103:
    value = index * 10
    if index == 101:
        value = 59
    if index == 102:
        value = 61
    result = 10
${prices
  .slice(1)
  .map(
    (price, i) => `    if ${60 + i * 50} <= value:
        result = ${price}`
  )
  .join('\n')}
    print(result)
    index = index + 1`,
};
