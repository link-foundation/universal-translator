import { readFileSync } from 'node:fs';

// The same caller receives two functions, so neither the name nor the
// operation can be inlined into the definition of twice.
export const callbacks = [
  {
    pageid: 7461,
    revision: 420619,
    stdout: '81\n64\n49\n36\n25\n16\n9\n4\n1\n0\n25\n',
    javascript: `function square(x) {
  return x * x;
}
function capture(value) {
  return () => square(value);
}
const actions = [];
let i = 0;
while (i < 10) {
  actions.push(capture(i));
  i++;
}
let j = 0;
while (j < 10) {
  const slot = 9 - j;
  console.log(actions[slot]());
  j++;
}
console.log(actions[5]());
`,
    python: `def square(x):
    return x * x
def capture(value):
    return lambda: square(value)
actions = []
i = 0
while i < 10:
    actions.append(capture(i))
    i += 1
j = 0
while j < 10:
    slot = 9 - j
    print(actions[slot]())
    j += 1
print(actions[5]())
`,
    go: `package main
import "fmt"

func square(x int) int {
    return x * x
}
func capture(value int) func() int {
    return func() int { return square(value) }
}
func main() {
    actions := []func() int{}
    i := 0
    for i < 10 {
        actions = append(actions, capture(i))
        i++
    }
    j := 0
    for j < 10 {
        slot := 9 - j
        fmt.Println(actions[slot]())
        j++
    }
    fmt.Println(actions[5]())
}
`,
    rust: `fn square(x: i64) -> i64 {
    return x * x;
}
fn capture(value: i64) -> impl Fn() -> i64 {
    return move || square(value);
}
fn main() {
    let mut actions = Vec::new();
    let mut i = 0;
    while i < 10 {
        actions.push(capture(i));
        i += 1;
    }
    let mut j = 0;
    while j < 10 {
        let slot = 9 - j;
        println!("{}", actions[slot as usize]());
        j += 1;
    }
    println!("{}", actions[5 as usize]());
}
`,
  },
  {
    pageid: 245,
    stdout: '81\n5\n16\n0\n',
    revision: 420265,
    javascript: `function square(n) {
  return n * n;
}
function increment(n) {
  return n + 1;
}
function twice(f, x) {
  return f(f(x));
}
console.log(twice(square, 3));
console.log(twice(increment, 3));
console.log(twice(square, -2));
console.log(twice(increment, -2));
`,
    python: `def square(n):
    return n * n
def increment(n):
    return n + 1
def twice(f, x):
    return f(f(x))
print(twice(square, 3))
print(twice(increment, 3))
print(twice(square, -2))
print(twice(increment, -2))
`,
    go: `package main
import "fmt"

func square(n int) int {
    return n * n
}
func increment(n int) int {
    return n + 1
}
func twice(f func(int) int, x int) int {
    return f(f(x))
}
func main() {
    fmt.Println(twice(square, 3))
    fmt.Println(twice(increment, 3))
    fmt.Println(twice(square, -2))
    fmt.Println(twice(increment, -2))
}
`,
    rust: `fn square(n: i64) -> i64 {
    return n * n;
}
fn increment(n: i64) -> i64 {
    return n + 1;
}
fn twice(f: std::rc::Rc<dyn Fn(i64) -> i64>, x: i64) -> i64 {
    return f(f(x));
}
fn main() {
    println!("{}", twice(std::rc::Rc::new(square), 3));
    println!("{}", twice(std::rc::Rc::new(increment), 3));
    println!("{}", twice(std::rc::Rc::new(square), -2));
    println!("{}", twice(std::rc::Rc::new(increment), -2));
}
`,
  },
  {
    pageid: 1917,
    revision: 420341,
    stdout: '25\n17\n36\n',
    javascript: readFileSync(
      new URL(
        '../../programs/callables/function-composition.js',
        import.meta.url
      ),
      'utf8'
    ),
    python: `def square(value):
    return value * value
def add_one(value):
    return value + 1
def compose(outer, inner):
    return lambda value: outer(inner(value))

square_after_add = compose(square, add_one)
add_after_square = compose(add_one, square)
print(square_after_add(4))
print(add_after_square(4))
print(compose(square_after_add, add_after_square)(2))
`,
    go: `package main
import "fmt"

func square(value int) int {
    return value * value
}
func addOne(value int) int {
    return value + 1
}
func compose(outer func(int) int, inner func(int) int) func(int) int {
    return func(value int) int {
        return outer(inner(value))
    }
}
func main() {
    squareAfterAdd := compose(square, addOne)
    addAfterSquare := compose(addOne, square)
    fmt.Println(squareAfterAdd(4))
    fmt.Println(addAfterSquare(4))
    fmt.Println(compose(squareAfterAdd, addAfterSquare)(2))
}
`,
    rust: `fn square(value: i64) -> i64 {
    return value * value;
}
fn add_one(value: i64) -> i64 {
    return value + 1;
}
fn compose(outer: std::rc::Rc<dyn Fn(i64) -> i64>, inner: std::rc::Rc<dyn Fn(i64) -> i64>) -> std::rc::Rc<dyn Fn(i64) -> i64> {
    return std::rc::Rc::new(move |value: i64| -> i64 {
        return outer(inner(value));
    });
}
fn main() {
    let square_after_add = compose(std::rc::Rc::new(square), std::rc::Rc::new(add_one));
    let add_after_square = compose(std::rc::Rc::new(add_one), std::rc::Rc::new(square));
    println!("{}", square_after_add(4));
    println!("{}", add_after_square(4));
    println!("{}", compose(square_after_add, add_after_square)(2));
}
`,
  },
  {
    pageid: 10163,
    revision: 417980,
    stdout: 'ping\nping\nping\npong\n',
    javascript: readFileSync(
      new URL('./repeat-callback.js', import.meta.url),
      'utf8'
    ),
    python: `def ping():
    print("ping")
def pong():
    print("pong")
def repeat_action(action, count):
    index = 0
    while index < count:
        action()
        index += 1
repeat_action(ping, 3)
repeat_action(pong, 0)
repeat_action(pong, 1)
`,
    go: `package main
import "fmt"
func ping() {
    fmt.Println("ping")
}
func pong() {
    fmt.Println("pong")
}
func repeatAction(action func(), count int) {
    for index := 0; index < count; index++ {
        action()
    }
}
func main() {
    repeatAction(ping, 3)
    repeatAction(pong, 0)
    repeatAction(pong, 1)
}
`,
    rust: `fn ping() {
    println!("ping");
}
fn pong() {
    println!("pong");
}
fn repeat_action(action: std::rc::Rc<dyn Fn() -> ()>, count: i64) {
    let mut index = 0;
    while index < count {
        action();
        index += 1;
    }
}
fn main() {
    repeat_action(std::rc::Rc::new(ping), 3);
    repeat_action(std::rc::Rc::new(pong), 0);
    repeat_action(std::rc::Rc::new(pong), 1);
}
`,
  },
];

export function callbackFixture({
  revision,
  javascript,
  python,
  go,
  rust,
  stdout,
}) {
  return {
    revision,
    scope: 'priority',
    source: javascript,
    sources: { python, go, rust },
    runs: [{ input: '', stdout }],
  };
}
