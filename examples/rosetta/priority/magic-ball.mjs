// Use original wording for the ten affirmative, five uncertain and five
// negative replies. Each nonempty question consumes exactly one draw.
const faces = [
  'I see a yes.',
  'Yes, take the chance.',
  'The path looks clear.',
  'Yes, and soon.',
  'Things look promising.',
  'A strong yes.',
  'The odds favor you.',
  'Everything points to yes.',
  'Yes, go ahead.',
  'My guess is yes.',
  'The answer is hazy.',
  'Give it another day.',
  'Too early to tell.',
  'I see two possibilities.',
  'Try a different question.',
  'I see a no.',
  'The odds are against it.',
  'No, take another path.',
  'It looks unlikely.',
  'My guess is no.',
];
const literals = faces.map((face) => JSON.stringify(face));
const list = literals.join(', ');
const owned = literals.map((s) => `String::from(${s})`).join(', ');
function play(input, values) {
  return {
    input,
    randomDraws: { bound: 20, values },
    stdout: values.map((i) => `${faces[i]}\n`).join(''),
  };
}

export const magicBall = {
  pageid: 11933,
  revision: 420387,
  javascript: `const replies = [${list}];
let question = readLine();
while (question !== "") {
  const face = Math.floor(Math.random() * 20);
  console.log(replies[face]);
  question = readLine();
}`,
  python: `replies = [${list}]
question = read_line()
while question != "":
    print(replies[randrange(20)])
    question = read_line()`,
  go: `func main() {
    answers := []string{${list}}
    question := utReadLine()
    for question != "" {
        pick := ut_random_below(20)
        fmt.Println(answers[pick])
        question = utReadLine()
    }
}`,
  rust: `fn main() {
    let faces = vec![${owned}];
    let mut line = read_line();
    while line != "" {
        let face = ut_random_below(20);
        println!("{}", faces[face as usize]);
        line = read_line();
    }
}`,
  runs: [
    play(
      `${'Will it rain tomorrow?\n'.repeat(20)}\nIgnored?\n`,
      faces.map((_, i) => (i * 7) % 20)
    ),
    play('Tea?\r\nCafé?', [19, 0]),
  ],
};
