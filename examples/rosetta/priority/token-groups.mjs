import { withText } from './strings.mjs';

// Lowercase English, optional "and", with either spaces or hyphens.
const units =
  'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty thirty forty fifty sixty seventy eighty ninety hundred thousand million'.split(
    ' '
  );
const amounts = [
  ...Array.from({ length: 20 }, (_, i) => i),
  20,
  30,
  40,
  50,
  60,
  70,
  80,
  90,
  100,
  1000,
  1000000,
];
const numbers = [
  ['zero', 0],
  ['eleven', 11],
  ['twenty-one', 21],
  ['eighty seven', 87],
  ['one hundred and one', 101],
  ['seven hundred thirty-three', 733],
  ['four thousand and seventeen', 4017],
  ['thirteen thousand six hundred twelve', 13612],
  ['two hundred and fifty-three thousand four hundred and sixteen', 253416],
  ['nine hundred ninety-nine thousand nine hundred ninety-nine', 999999],
  ['one million', 1000000],
];
const english = withText({
  pageid: 9571,
  revision: 420862,
  name: 'read_number',
  textLists: [1],
  inputs: numbers.map(([word]) => [word, units, amounts]),
  expected: numbers.map(([, value]) => value),
  javascript: `function read_number(text, names, values) {
  const line = text + " ";
  let start = 0;
  let total = 0;
  let group = 0;
  for (let i = 0; i < ut_scalar_length(line); i++) {
    const c = ut_scalar_at(line, i);
    if (c === " " || c === "-") {
      const word = ut_scalar_slice(line, start, i);
      start = i + 1;
      for (let j = 0; j < names.length; j++) {
        if (names[j] === word) {
          const value = values[j];
          if (value >= 1000) {
            total += group * value;
            group = 0;
          } else if (value === 100) {
            group *= 100;
          } else {
            group += value;
          }
        }
      }
    }
  }
  return total + group;
}`,
  python: `def read_number(text, names, values):
    line = text + " "
    start = 0
    total = 0
    group = 0
    for i in range(ut_scalar_length(line)):
        c = ut_scalar_at(line, i)
        if c == " " or c == "-":
            word = ut_scalar_slice(line, start, i)
            start = i + 1
            for j in range(len(names)):
                if names[j] == word:
                    value = values[j]
                    if value >= 1000:
                        total += group * value
                        group = 0
                    elif value == 100:
                        group *= 100
                    else:
                        group += value
    return total + group`,
  go: `func read_number(text string, names []string, values []int) int {
  line := text + " "
  start := 0
  total := 0
  group := 0
  for i := 0; i < ut_scalar_length(line); i++ {
    c := ut_scalar_at(line, i)
    if c == " " || c == "-" {
      word := ut_scalar_slice(line, start, i)
      start = i + 1
      for j := 0; j < len(names); j++ {
        if names[j] == word {
          value := values[j]
          if value >= 1000 {
            total += group * value
            group = 0
          } else if value == 100 {
            group *= 100
          } else {
            group += value
          }
        }
      }
    }
  }
  return total + group
}`,
  rust: `fn read_number(text: &str, names: Vec<String>, values: Vec<i64>) -> i64 {
  let line = format!("{} ", text);
  let mut start = 0;
  let mut total = 0;
  let mut group = 0;
  for i in 0..ut_scalar_length(&line) {
    let c = ut_scalar_at(&line, i);
    if c == " " || c == "-" {
      let word = ut_scalar_slice(&line, start, i);
      start = i + 1;
      for j in 0..names.len() as i64 {
        if names[j as usize] == word {
          let value = values[j as usize];
          if value >= 1000 {
            total += group * value;
            group = 0;
          } else if value == 100 {
            group *= 100;
          } else {
            group += value;
          }
        }
      }
    }
  }
  return total + group;
}`,
});

const expressions = [
  '3 4 2 * 1 5 - 2 3 ^ ^ / +',
  '1 2 + 3 4 + ^ 5 6 + ^',
  '12 34 56 - -',
  'a b c * /',
  '123',
];
const precedence = { '+': 2, '-': 2, '*': 3, '/': 3, '^': 4 };
function printTree(node, required = 0) {
  if (typeof node === 'string') {
    return node;
  }
  const { left, op, right } = node;
  const p = precedence[op];
  const text = [
    printTree(left, p + Number(op === '^')),
    op,
    printTree(right, p + Number(op !== '^')),
  ].join(' ');
  return p < required ? `( ${text} )` : text;
}
function trace(input) {
  const trees = [];
  const rows = input.split(' ').map((token) => {
    if (Object.hasOwn(precedence, token)) {
      const right = trees.pop();
      trees.push({ left: trees.pop(), op: token, right });
    } else {
      trees.push(token);
    }
    return `${token} -> ${trees.map((t) => printTree(t)).join(' | ')}`;
  });
  return [...rows, printTree(trees[0])].join('\n');
}
const rpn = withText({
  pageid: 8196,
  revision: 418673,
  name: 'infix',
  inputs: expressions.map((s) => [s]),
  expected: expressions.map(trace),
  javascript: `function infix(text) {
  const line = text + " ";
  const n = ut_scalar_length(line);
  const stack = new Array(n).fill("");
  const levels = new Array(n).fill(0);
  let start = 0;
  let top = 0;
  let out = "";
  for (let i = 0; i < n; i++) {
    if (ut_scalar_at(line, i) === " ") {
      const token = ut_scalar_slice(line, start, i);
      start = i + 1;
      let level = 5;
      if (token === "+" || token === "-") {
        level = 2;
      } else if (token === "*" || token === "/") {
        level = 3;
      } else if (token === "^") {
        level = 4;
      }
      let expr = token;
      if (level < 5) {
        top -= 2;
        let left = stack[top];
        let right = stack[top + 1];
        if (levels[top] < level || (level === 4 && levels[top] === level)) {
          left = "( " + left + " )";
        }
        if (levels[top + 1] < level || (level !== 4 && levels[top + 1] === level)) {
          right = "( " + right + " )";
        }
        expr = left + " " + token + " " + right;
      }
      stack[top] = expr;
      levels[top] = level;
      top++;
      out += token + " -> " + stack[0];
      for (let j = 1; j < top; j++) {
        out += " | " + stack[j];
      }
      out += "\\n";
    }
  }
  return out + stack[0];
}`,
  python: `def infix(text):
    line = text + " "
    n = ut_scalar_length(line)
    stack = [""] * n
    levels = [0] * n
    start = 0
    top = 0
    out = ""
    for i in range(n):
        if ut_scalar_at(line, i) == " ":
            token = ut_scalar_slice(line, start, i)
            start = i + 1
            level = 5
            if token == "+" or token == "-":
                level = 2
            elif token == "*" or token == "/":
                level = 3
            elif token == "^":
                level = 4
            expr = token
            if level < 5:
                top -= 2
                left = stack[top]
                right = stack[top + 1]
                if levels[top] < level or (level == 4 and levels[top] == level):
                    left = "( " + left + " )"
                if levels[top + 1] < level or (level != 4 and levels[top + 1] == level):
                    right = "( " + right + " )"
                expr = left + " " + token + " " + right
            stack[top] = expr
            levels[top] = level
            top += 1
            out += token + " -> " + stack[0]
            for j in range(1, top):
                out += " | " + stack[j]
            out += "\\n"
    return out + stack[0]`,
  go: `func infix(text string) string {
  line := text + " "
  n := ut_scalar_length(line)
  stack := make([]string, n)
  levels := make([]int, n)
  start := 0
  top := 0
  out := ""
  for i := 0; i < n; i++ {
    if ut_scalar_at(line, i) == " " {
      token := ut_scalar_slice(line, start, i)
      start = i + 1
      level := 5
      if token == "+" || token == "-" {
        level = 2
      } else if token == "*" || token == "/" {
        level = 3
      } else if token == "^" {
        level = 4
      }
      expr := token
      if level < 5 {
        top -= 2
        left := stack[top]
        right := stack[top + 1]
        if levels[top] < level || (level == 4 && levels[top] == level) {
          left = "( " + left + " )"
        }
        if levels[top + 1] < level || (level != 4 && levels[top + 1] == level) {
          right = "( " + right + " )"
        }
        expr = left + " " + token + " " + right
      }
      stack[top] = expr
      levels[top] = level
      top++
      out += token + " -> " + stack[0]
      for j := 1; j < top; j++ {
        out += " | " + stack[j]
      }
      out += "\\n"
    }
  }
  return out + stack[0]
}`,
  rust: `fn infix(text: &str) -> String {
  let line = format!("{} ", text);
  let n = ut_scalar_length(&line);
  let mut stack = vec![String::new(); n as usize];
  let mut levels = vec![0; n as usize];
  let mut start = 0;
  let mut top = 0;
  let mut out = String::new();
  for i in 0..n {
    if ut_scalar_at(&line, i) == " " {
      let token = ut_scalar_slice(&line, start, i);
      start = i + 1;
      let mut level = 5;
      if token == "+" || token == "-" {
        level = 2;
      } else if token == "*" || token == "/" {
        level = 3;
      } else if token == "^" {
        level = 4;
      }
      let mut expr = token.clone();
      if level < 5 {
        top -= 2;
        let mut left = stack[top as usize].clone();
        let mut right = stack[(top + 1) as usize].clone();
        if levels[top as usize] < level || (level == 4 && levels[top as usize] == level) {
          left = format!("( {} )", left);
        }
        if levels[(top + 1) as usize] < level || (level != 4 && levels[(top + 1) as usize] == level) {
          right = format!("( {} )", right);
        }
        expr = format!("{} {} {}", left, token, right);
      }
      stack[top as usize] = expr;
      levels[top as usize] = level;
      top += 1;
      out = format!("{}{} -> {}", out, token, stack[0]);
      for j in 1..top {
        out = format!("{} | {}", out, stack[j as usize]);
      }
      out.push_str("\\n");
    }
  }
  return format!("{}{}", out, stack[0]);
}`,
});

// Hand-traced stack (bottom first) and output after each token.
// Include both left-associative pops and a nested right-associative power.
const yard = withText({
  pageid: 8194,
  revision: 418547,
  name: 'postfix',
  inputs: [
    ['3 + 4 * 2 / ( 1 - 5 ) ^ 2 ^ 3'],
    ['12 - 34 + 56'],
    ['( x ^ y ) ^ z'],
  ],
  expected: [
    `3 emit [] 3
+ push [+] 3
4 emit [+] 3 4
* push [+*] 3 4
2 emit [+*] 3 4 2
/ pop push [+/] 3 4 2 *
( push [+/(] 3 4 2 *
1 emit [+/(] 3 4 2 * 1
- push [+/(-] 3 4 2 * 1
5 emit [+/(-] 3 4 2 * 1 5
) pop close [+/] 3 4 2 * 1 5 -
^ push [+/^] 3 4 2 * 1 5 -
2 emit [+/^] 3 4 2 * 1 5 - 2
^ push [+/^^] 3 4 2 * 1 5 - 2
3 emit [+/^^] 3 4 2 * 1 5 - 2 3
3 4 2 * 1 5 - 2 3 ^ ^ / +`,
    `12 emit [] 12
- push [-] 12
34 emit [-] 12 34
+ pop push [+] 12 34 -
56 emit [+] 12 34 - 56
12 34 - 56 +`,
    `( push [(]
x emit [(] x
^ push [(^] x
y emit [(^] x y
) pop close [] x y ^
^ push [^] x y ^
z emit [^] x y ^ z
x y ^ z ^`,
  ],
  javascript: `function postfix(text) {
  const line = text + " ";
  const n = ut_scalar_length(line);
  const levels = new Array(n).fill(0);
  let start = 0;
  let stack = "";
  let queue = "";
  let trace = "";
  for (let i = 0; i < n; i++) {
    if (ut_scalar_at(line, i) === " ") {
      const token = ut_scalar_slice(line, start, i);
      start = i + 1;
      let level = 5;
      if (token === "+" || token === "-") {
        level = 2;
      } else if (token === "*" || token === "/") {
        level = 3;
      } else if (token === "^") {
        level = 4;
      } else if (token === "(" || token === ")") {
        level = 1;
      }
      trace += token;
      if (level === 5) {
        queue += " " + token;
        trace += " emit";
      } else {
        let top = ut_scalar_length(stack);
        while (top > 0 && token !== "(" && (levels[top - 1] > level || (level > 1 && level < 4 && levels[top - 1] === level))) {
          top--;
          queue += " " + ut_scalar_at(stack, top);
          trace += " pop";
        }
        if (token === ")") {
          stack = ut_scalar_slice(stack, 0, top - 1);
          trace += " close";
        } else {
          levels[top] = level;
          stack = ut_scalar_slice(stack, 0, top) + token;
          trace += " push";
        }
      }
      trace += " [" + stack + "]" + queue + "\\n";
    }
  }
  let remaining = ut_scalar_length(stack);
  while (remaining > 0) {
    remaining--;
    queue += " " + ut_scalar_at(stack, remaining);
  }
  return trace + ut_scalar_slice(queue, 1, ut_scalar_length(queue));
}`,
  python: `def postfix(text):
    line = text + " "
    n = ut_scalar_length(line)
    levels = [0] * n
    start = 0
    stack = ""
    queue = ""
    trace = ""
    for i in range(n):
        if ut_scalar_at(line, i) == " ":
            token = ut_scalar_slice(line, start, i)
            start = i + 1
            level = 5
            if token == "+" or token == "-":
                level = 2
            elif token == "*" or token == "/":
                level = 3
            elif token == "^":
                level = 4
            elif token == "(" or token == ")":
                level = 1
            trace += token
            if level == 5:
                queue += " " + token
                trace += " emit"
            else:
                top = ut_scalar_length(stack)
                while top > 0 and token != "(" and (levels[top - 1] > level or (level > 1 and level < 4 and levels[top - 1] == level)):
                    top -= 1
                    queue += " " + ut_scalar_at(stack, top)
                    trace += " pop"
                if token == ")":
                    stack = ut_scalar_slice(stack, 0, top - 1)
                    trace += " close"
                else:
                    levels[top] = level
                    stack = ut_scalar_slice(stack, 0, top) + token
                    trace += " push"
            trace += " [" + stack + "]" + queue + "\\n"
    remaining = ut_scalar_length(stack)
    while remaining > 0:
        remaining -= 1
        queue += " " + ut_scalar_at(stack, remaining)
    return trace + ut_scalar_slice(queue, 1, ut_scalar_length(queue))`,
  go: `func postfix(text string) string {
  line := text + " "
  n := ut_scalar_length(line)
  levels := make([]int, n)
  start := 0
  stack := ""
  queue := ""
  trace := ""
  for i := 0; i < n; i++ {
    if ut_scalar_at(line, i) == " " {
      token := ut_scalar_slice(line, start, i)
      start = i + 1
      level := 5
      if token == "+" || token == "-" {
        level = 2
      } else if token == "*" || token == "/" {
        level = 3
      } else if token == "^" {
        level = 4
      } else if token == "(" || token == ")" {
        level = 1
      }
      trace += token
      if level == 5 {
        queue += " " + token
        trace += " emit"
      } else {
        top := ut_scalar_length(stack)
        for top > 0 && token != "(" && (levels[top - 1] > level || (level > 1 && level < 4 && levels[top - 1] == level)) {
          top--
          queue += " " + ut_scalar_at(stack, top)
          trace += " pop"
        }
        if token == ")" {
          stack = ut_scalar_slice(stack, 0, top - 1)
          trace += " close"
        } else {
          levels[top] = level
          stack = ut_scalar_slice(stack, 0, top) + token
          trace += " push"
        }
      }
      trace += " [" + stack + "]" + queue + "\\n"
    }
  }
  remaining := ut_scalar_length(stack)
  for remaining > 0 {
    remaining--
    queue += " " + ut_scalar_at(stack, remaining)
  }
  return trace + ut_scalar_slice(queue, 1, ut_scalar_length(queue))
}`,
  rust: `fn postfix(text: &str) -> String {
  let line = format!("{} ", text);
  let n = ut_scalar_length(&line);
  let mut levels = vec![0; n as usize];
  let mut start = 0;
  let mut stack = String::new();
  let mut queue = String::new();
  let mut trace = String::new();
  for i in 0..n {
    if ut_scalar_at(&line, i) == " " {
      let token = ut_scalar_slice(&line, start, i);
      start = i + 1;
      let mut level = 5;
      if token == "+" || token == "-" {
        level = 2;
      } else if token == "*" || token == "/" {
        level = 3;
      } else if token == "^" {
        level = 4;
      } else if token == "(" || token == ")" {
        level = 1;
      }
      trace.push_str(&token);
      if level == 5 {
        queue = format!("{} {}", queue, token);
        trace.push_str(" emit");
      } else {
        let mut top = ut_scalar_length(&stack);
        while top > 0 && token != "(" && (levels[(top - 1) as usize] > level || (level > 1 && level < 4 && levels[(top - 1) as usize] == level)) {
          top -= 1;
          queue = format!("{} {}", queue, ut_scalar_at(&stack, top));
          trace.push_str(" pop");
        }
        if token == ")" {
          stack = ut_scalar_slice(&stack, 0, top - 1);
          trace.push_str(" close");
        } else {
          levels[top as usize] = level;
          stack = format!("{}{}", ut_scalar_slice(&stack, 0, top), token);
          trace.push_str(" push");
        }
      }
      trace = format!("{} [{}]{}\\n", trace, stack, queue);
    }
  }
  let mut remaining = ut_scalar_length(&stack);
  while remaining > 0 {
    remaining -= 1;
    queue = format!("{} {}", queue, ut_scalar_at(&stack, remaining));
  }
  return format!("{}{}", trace, ut_scalar_slice(&queue, 1, ut_scalar_length(&queue)));
}`,
});
export const tokenGroups = [english, rpn, yard];
