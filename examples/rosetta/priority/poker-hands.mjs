import { withText } from './strings.mjs';

// Map the three card notations to suit-major indices, skipping the Unicode
// knight slot in each suit. Compare rank frequencies with the available
// jokers and test every five-rank window, including both ace positions.
const faces = 'a 2 3 4 5 6 7 8 9 10 j q k'.split(' ');
const cards = ['♥♦♣♠', 'hdcs'].flatMap((suits) =>
  [...suits].flatMap((suit) => faces.map((face) => face + suit))
);
const symbols = [0x1f0b1, 0x1f0c1, 0x1f0d1, 0x1f0a1].flatMap((base) =>
  faces.map((_, i) => String.fromCodePoint(base + i + Number(i > 10)))
);
const variants = [...cards, ...cards.map((c) => c.toUpperCase()), ...symbols];
const names = variants.map((c) => JSON.stringify(c)).join(', ');
const rustNames = variants.map((c) => `String::from("${c}")`).join(', ');
const results = [
  'invalid',
  'high-card',
  'one-pair',
  'two-pair',
  'three-of-a-kind',
  'straight',
  'flush',
  'full-house',
  'four-of-a-kind',
  'straight-flush',
  'five-of-a-kind',
];
const labels = results.map((s) => JSON.stringify(s)).join(', ');
const rustLabels = results.map((s) => `String::from("${s}")`).join(', ');
const cases = [
  ['2♥ 2♦ 2♣ k♣ q♦', 4],
  ['2♥ 5♥ 7♦ 8♣ 9♠', 1],
  ['a♥ 2♦ 3♣ 4♣ 5♦', 5],
  ['2♥ 3♥ 2♦ 3♣ 3♦', 7],
  ['2♥ 7♥ 2♦ 3♣ 3♦', 3],
  ['2♥ 7♥ 7♦ 7♣ 7♠', 8],
  ['10♥ j♥ q♥ k♥ a♥', 9],
  ['4♥ 4♠ k♠ 5♦ 10♠', 2],
  ['q♣ 10♣ 7♣ 6♣ q♣', 0],
  ['joker  2♦  2♠  k♠  q♦', 4],
  ['joker  5♥  7♦  8♠  9♦', 5],
  ['joker  2♦  3♠  4♠  5♠', 5],
  ['joker  3♥  2♦  3♠  3♦', 8],
  ['joker  7♥  2♦  3♠  3♦', 4],
  ['joker  7♥  7♦  7♠  7♣', 10],
  ['joker  j♥  q♥  k♥  A♥', 9],
  ['joker  4♣  k♣  5♦ 10♠', 2],
  ['joker  k♣  7♣  6♣  4♣', 6],
  ['joker  2♦  joker  4♠  5♠', 5],
  ['joker  Q♦  joker  A♠ 10♠', 5],
  ['joker  Q♦  joker  A♦ 10♦', 9],
  ['joker  2♦  2♠  joker  q♦', 8],
  ['2h 3h 5h 9h ah', 6],
  ['2h 2♥ 4c 5d 6s', 0],
  ['2h 3d 4s 5h', 0],
  ['🂡 🂢 🂣 🂤 🂥', 9],
  ['🂫 🂭 🂮 🂡 🂪', 9],
  ['2x 3d 4s 5h 6d', 0],
  ['joker joker joker 2h 3h', 0],
  ['4c 4d 9c 9d joker', 7],
  ['10d jc qs kh ah 2h', 0],
];
const poker = withText({
  pageid: 9814,
  revision: 418203,
  name: 'analyse',
  inputs: cases.map(([text]) => [text]),
  expected: cases.map(([, rank]) => results[rank]),
  javascript: `function analyse(text) {
  const cards = [${names}];
  const labels = [${labels}];
  const seen = new Array(52).fill(0);
  const ranks = new Array(13).fill(0);
  const suits = new Array(4).fill(0);
  const line = text + " ";
  let start = 0;
  let count = 0;
  let wild = 0;
  for (let i = 0; i < ut_scalar_length(line); i++) {
    if (ut_scalar_at(line, i) === " ") {
      if (i > start) {
        const card = ut_scalar_slice(line, start, i);
        count++;
        if (card === "joker") {
          wild++;
        } else {
          let pos = 0;
          while (pos < cards.length && cards[pos] !== card) {
            pos++;
          }
          const index = pos % 52;
          if (pos === cards.length || seen[index] === 1) {
            return "invalid";
          }
          seen[index] = 1;
          ranks[index % 13]++;
          const suit = Math.floor(index / 13);
          suits[suit]++;
        }
      }
      start = i + 1;
    }
  }
  if (count !== 5 || wild > 2) {
    return "invalid";
  }
  let first = 0;
  let second = 0;
  let straight = 0;
  let flush = 0;
  for (let j = 0; j < 13; j++) {
    if (ranks[j] > first) {
      second = first;
      first = ranks[j];
    } else if (ranks[j] > second) {
      second = ranks[j];
    }
    if (j < 4 && suits[j] + wild === 5) {
      flush = 1;
    }
    if (j < 10) {
      let missing = 0;
      for (let k = 0; k < 5; k++) {
        if (ranks[(j + k) % 13] === 0) {
          missing++;
        }
      }
      if (missing <= wild) {
        straight = 1;
      }
    }
  }
  const best = first + wild;
  let rank = 1;
  if (best === 5) {
    rank = 10;
  } else if (straight + flush === 2) {
    rank = 9;
  } else if (best === 4) {
    rank = 8;
  } else if (best === 3 && second === 2) {
    rank = 7;
  } else if (flush === 1) {
    rank = 6;
  } else if (straight === 1) {
    rank = 5;
  } else if (best === 3) {
    rank = 4;
  } else if (best === 2) {
    rank = 1 + second;
  }
  return labels[rank];
}`,
  python: `def analyse(text):
    cards = [${names}]
    labels = [${labels}]
    seen = [0] * 52
    ranks = [0] * 13
    suits = [0] * 4
    line = text + " "
    start = 0
    count = 0
    wild = 0
    for i in range(ut_scalar_length(line)):
        if ut_scalar_at(line, i) == " ":
            if i > start:
                card = ut_scalar_slice(line, start, i)
                count += 1
                if card == "joker":
                    wild += 1
                else:
                    pos = 0
                    while pos < len(cards) and cards[pos] != card:
                        pos += 1
                    index = pos % 52
                    if pos == len(cards) or seen[index] == 1:
                        return "invalid"
                    seen[index] = 1
                    ranks[index % 13] += 1
                    suits[index // 13] += 1
            start = i + 1
    if count != 5 or wild > 2:
        return "invalid"
    first = 0
    second = 0
    straight = 0
    flush = 0
    for j in range(13):
        if ranks[j] > first:
            second = first
            first = ranks[j]
        elif ranks[j] > second:
            second = ranks[j]
        if j < 4 and suits[j] + wild == 5:
            flush = 1
        if j < 10:
            missing = 0
            for k in range(5):
                if ranks[(j + k) % 13] == 0:
                    missing += 1
            if missing <= wild:
                straight = 1
    best = first + wild
    rank = 1
    if best == 5:
        rank = 10
    elif straight + flush == 2:
        rank = 9
    elif best == 4:
        rank = 8
    elif best == 3 and second == 2:
        rank = 7
    elif flush == 1:
        rank = 6
    elif straight == 1:
        rank = 5
    elif best == 3:
        rank = 4
    elif best == 2:
        rank = 1 + second
    return labels[rank]`,
  go: `func analyse(text string) string {
  cards := []string{${names}}
  labels := []string{${labels}}
  seen := make([]int, 52)
  ranks := make([]int, 13)
  suits := make([]int, 4)
  line := text + " "
  start := 0
  count := 0
  wild := 0
  for i := 0; i < ut_scalar_length(line); i++ {
    if ut_scalar_at(line, i) == " " {
      if i > start {
        card := ut_scalar_slice(line, start, i)
        count++
        if card == "joker" {
          wild++
        } else {
          pos := 0
          for pos < len(cards) && cards[pos] != card {
            pos++
          }
          index := pos % 52
          if pos == len(cards) || seen[index] == 1 {
            return "invalid"
          }
          seen[index] = 1
          ranks[index % 13]++
          suits[index / 13]++
        }
      }
      start = i + 1
    }
  }
  if count != 5 || wild > 2 {
    return "invalid"
  }
  first := 0
  second := 0
  straight := 0
  flush := 0
  for j := 0; j < 13; j++ {
    if ranks[j] > first {
      second = first
      first = ranks[j]
    } else if ranks[j] > second {
      second = ranks[j]
    }
    if j < 4 && suits[j] + wild == 5 {
      flush = 1
    }
    if j < 10 {
      missing := 0
      for k := 0; k < 5; k++ {
        if ranks[(j + k) % 13] == 0 {
          missing++
        }
      }
      if missing <= wild {
        straight = 1
      }
    }
  }
  best := first + wild
  rank := 1
  if best == 5 {
    rank = 10
  } else if straight + flush == 2 {
    rank = 9
  } else if best == 4 {
    rank = 8
  } else if best == 3 && second == 2 {
    rank = 7
  } else if flush == 1 {
    rank = 6
  } else if straight == 1 {
    rank = 5
  } else if best == 3 {
    rank = 4
  } else if best == 2 {
    rank = 1 + second
  }
  return labels[rank]
}`,
  rust: `fn analyse(text: &str) -> String {
  let cards = vec![${rustNames}];
  let labels = vec![${rustLabels}];
  let mut seen = vec![0; 52];
  let mut ranks = vec![0; 13];
  let mut suits = vec![0; 4];
  let line = format!("{} ", text);
  let mut start = 0;
  let mut count = 0;
  let mut wild = 0;
  for i in 0..ut_scalar_length(&line) {
    if ut_scalar_at(&line, i) == " " {
      if i > start {
        let card = ut_scalar_slice(&line, start, i);
        count += 1;
        if card == "joker" {
          wild += 1;
        } else {
          let mut pos = 0;
          while pos < cards.len() as i64 && cards[pos as usize] != card {
            pos += 1;
          }
          let index = pos % 52;
          if pos == cards.len() as i64 || seen[index as usize] == 1 {
            return String::from("invalid");
          }
          seen[index as usize] = 1;
          ranks[(index % 13) as usize] += 1;
          suits[(index / 13) as usize] += 1;
        }
      }
      start = i + 1;
    }
  }
  if count != 5 || wild > 2 {
    return String::from("invalid");
  }
  let mut first = 0;
  let mut second = 0;
  let mut straight = 0;
  let mut flush = 0;
  for j in 0..13 {
    if ranks[j as usize] > first {
      second = first;
      first = ranks[j as usize];
    } else if ranks[j as usize] > second {
      second = ranks[j as usize];
    }
    if j < 4 && suits[j as usize] + wild == 5 {
      flush = 1;
    }
    if j < 10 {
      let mut missing = 0;
      for k in 0..5 {
        if ranks[((j + k) % 13) as usize] == 0 {
          missing += 1;
        }
      }
      if missing <= wild {
        straight = 1;
      }
    }
  }
  let best = first + wild;
  let mut rank = 1;
  if best == 5 {
    rank = 10;
  } else if straight + flush == 2 {
    rank = 9;
  } else if best == 4 {
    rank = 8;
  } else if best == 3 && second == 2 {
    rank = 7;
  } else if flush == 1 {
    rank = 6;
  } else if straight == 1 {
    rank = 5;
  } else if best == 3 {
    rank = 4;
  } else if best == 2 {
    rank = 1 + second;
  }
  return labels[rank as usize].clone();
}`,
});

export const pokerHands = [poker];
