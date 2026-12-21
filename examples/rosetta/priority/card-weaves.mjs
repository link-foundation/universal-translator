// The programs physically interleave both halves. Card i lands at
// 2*i mod (size - 1), with the last card fixed, so the first return
// of card 1 certifies that every other card has returned too.
const sizes = [2, 4, 8, 24, 52, 100, 1020, 1024, 10000];
const perfect = {
  pageid: 10580,
  revision: 419756,
  name: 'period',
  inputs: sizes.map((size) => [size]),
  expected: [1, 2, 3, 11, 8, 30, 1018, 10, 300],
  javascript: `function shuffle(cards) {
  const size = cards.length;
  const half = Math.floor(size / 2);
  const out = new Array(size).fill(0);
  for (let k = 0; k < half; k++) {
    out[2 * k] = cards[k];
    out[2 * k + 1] = cards[k + half];
  }
  return out;
}
function period(size) {
  let deck = new Array(size).fill(0);
  for (let i = 0; i < size; i++) {
    deck[i] = i;
  }
  let times = 0;
  while (times === 0 || deck[1] !== 1) {
    deck = shuffle(deck);
    times++;
  }
  return times;
}`,
  python: `def shuffle(cards):
    size = len(cards)
    half = size // 2
    out = [0] * size
    for k in range(half):
        out[2 * k] = cards[k]
        out[2 * k + 1] = cards[k + half]
    return out

def period(size):
    deck = [0] * size
    for i in range(size):
        deck[i] = i
    times = 0
    while times == 0 or deck[1] != 1:
        deck = shuffle(deck)
        times += 1
    return times`,
  go: `func shuffle(cards []int) []int {
  size := len(cards)
  half := size / 2
  out := make([]int, size)
  for k := 0; k < half; k++ {
    out[2 * k] = cards[k]
    out[2 * k + 1] = cards[k + half]
  }
  return out
}
func period(size int) int {
  deck := make([]int, size)
  for i := 0; i < size; i++ {
    deck[i] = i
  }
  times := 0
  for times == 0 || deck[1] != 1 {
    deck = shuffle(deck)
    times++
  }
  return times
}`,
  rust: `fn shuffle(cards: Vec<i64>) -> Vec<i64> {
  let size = cards.len() as i64;
  let half = size / 2;
  let mut out = vec![0; size as usize];
  for k in 0..half {
    out[(2 * k) as usize] = cards[k as usize];
    out[(2 * k + 1) as usize] = cards[(k + half) as usize];
  }
  return out;
}
fn period(size: i64) -> i64 {
  let mut deck = vec![0; size as usize];
  for i in 0..size {
    deck[i as usize] = i;
  }
  let mut times = 0;
  while times == 0 || deck[1] != 1 {
    deck = shuffle(deck);
    times += 1;
  }
  return times;
}`,
};
export const cardWeaves = [perfect];
