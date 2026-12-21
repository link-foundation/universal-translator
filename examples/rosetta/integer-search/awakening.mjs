import { sampler } from './sampling.mjs';

const draw = sampler();
let heads = 0;
for (let i = 0; i < 1024; i++) {
  heads += draw(2);
}
const questions = 2048 - heads;
export const awakening = {
  pageid: 13613,
  revision: 420961,
  expected: [heads, questions, Math.floor((10000 * heads) / questions)],
  js: `let state = 14;
let heads = 0;
let questions = 0;
for (let trial = 0; trial < 1024; trial++) {
  state = (state * 25173 + 13849) % 65536;
  questions++;
  if (state < 32768) {
    questions++;
  }
  if (state >= 32768) {
    heads++;
  }
}
console.log(heads);
console.log(questions);
console.log(Math.trunc(10000 * heads / questions));`,
  python: `state = 14
tails = 0
trial = 0
while trial < 1024:
    step = state * 25173
    total = step + 13849
    state = total % 65536
    coin = state // 32768
    added = 1 - coin
    tails = tails + added
    trial = trial + 1
heads = trial - tails
questions = trial + tails
scaled = heads * 10000
basis = scaled // questions
print(heads)
print(questions)
print(basis)`,
};
