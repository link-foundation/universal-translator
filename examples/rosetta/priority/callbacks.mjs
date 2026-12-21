import { readFileSync } from 'node:fs';

// The same caller receives two functions, so neither the name nor the
// operation can be inlined into the definition of twice.
export const callbacks = [
  {
    pageid: 2301,
    revision: 415949,
    stdout: '149\n572\n380\n',
    javascript: `function encode({hundreds, tens, units = 0}) {
  return 100 * hundreds + 10 * tens + units;
}
console.log(encode({units: 9, hundreds: 1, tens: 4}));
console.log(encode({tens: 7, units: 2, hundreds: 5}));
console.log(encode({tens: 8, hundreds: 3}));
`,
    python: `def encode(hundreds, tens, units=0):
    return 100 * hundreds + 10 * tens + units
print(encode(units=9, hundreds=1, tens=4))
print(encode(tens=7, units=2, hundreds=5))
print(encode(tens=8, hundreds=3))
`,
    go: `package main
import "fmt"

type Digits struct { hundreds int; tens int; units int }
func encode(digits Digits) int {
    return 100 * digits.hundreds + 10 * digits.tens + digits.units
}
func main() {
    fmt.Println(encode(Digits{units: 9, hundreds: 1, tens: 4}))
    fmt.Println(encode(Digits{tens: 7, units: 2, hundreds: 5}))
    fmt.Println(encode(Digits{tens: 8, hundreds: 3}))
}
`,
    rust: `struct Digits { hundreds: i64, tens: i64, units: i64 }
fn encode(digits: Digits) -> i64 {
    return 100 * digits.hundreds + 10 * digits.tens + digits.units;
}
fn main() {
    println!("{}", encode(Digits {units: 9, hundreds: 1, tens: 4}));
    println!("{}", encode(Digits {tens: 7, units: 2, hundreds: 5}));
    println!("{}", encode(Digits {tens: 8, hundreds: 3, units: 0}));
}
`,
  },
  {
    pageid: 1219,
    revision: 418131,
    stdout: '11\n12\n13\n7\n1\n4\n9\n16\n',
    javascript: `function display(...values) {
  let pos = 0;
  while (pos < values.length) {
    console.log(values[pos]);
    pos++;
  }
}
display(11, 12, 13);
display();
display(7);
const squares = [];
let n = 1;
while (n <= 4) {
  squares.push(n * n);
  n++;
}
display(...squares);
`,
    python: `def display(*values):
    pos = 0
    while pos < len(values):
        print(values[pos])
        pos += 1
display(11, 12, 13)
display()
display(7)
squares = []
n = 1
while n <= 4:
    squares.append(n * n)
    n += 1
display(*squares)
`,
    go: `package main
import "fmt"

func display(values ...int) {
    pos := 0
    for pos < len(values) {
        fmt.Println(values[pos])
        pos++
    }
}
func main() {
    display(11, 12, 13)
    display()
    display(7)
    squares := []int{}
    n := 1
    for n <= 4 {
        squares = append(squares, n * n)
        n++
    }
    display(squares...)
}
`,
    rust: `fn display(values: Vec<i64>) {
    let mut pos = 0;
    while pos < values.len() as i64 {
        println!("{}", values[pos as usize]);
        pos += 1;
    }
}
fn main() {
    display(vec![11, 12, 13]);
    display(vec![]);
    display(vec![7]);
    let mut squares: Vec<i64> = Vec::new();
    let mut n = 1;
    while n <= 4 {
        squares.push(n * n);
        n += 1;
    }
    display(squares);
}
`,
  },
  {
    pageid: 7921,
    revision: 418106,
    stdout: '12\n6\n5\n-7\n',
    javascript: `function sumDifference(left, right) {
  return [left + right, left - right];
}
const [total, delta] = sumDifference(9, 3);
console.log(total);
console.log(delta);
const [secondTotal, secondDelta] = sumDifference(-1, 6);
console.log(secondTotal);
console.log(secondDelta);
`,
    python: `def sum_difference(left, right):
    return left + right, left - right
total, delta = sum_difference(9, 3)
print(total)
print(delta)
second_total, second_delta = sum_difference(-1, 6)
print(second_total)
print(second_delta)
`,
    go: `package main
import "fmt"

func sumDifference(left int, right int) (int, int) {
    return left + right, left - right
}
func main() {
    total, delta := sumDifference(9, 3)
    fmt.Println(total)
    fmt.Println(delta)
    secondTotal, secondDelta := sumDifference(-1, 6)
    fmt.Println(secondTotal)
    fmt.Println(secondDelta)
}
`,
    rust: `fn sum_difference(left: i64, right: i64) -> (i64, i64) {
    return (left + right, left - right);
}
fn main() {
    let (total, delta) = sum_difference(9, 3);
    println!("{}", total);
    println!("{}", delta);
    let (second_total, second_delta) = sum_difference(-1, 6);
    println!("{}", second_total);
    println!("{}", second_delta);
}
`,
  },
  {
    pageid: 7434,
    revision: 419821,
    stdout: '7\n10\n16\n',
    javascript: `function initial() {
  return 7;
}
function increment(n) {
  return n + 1;
}
function combine(left, right) {
  return left + right;
}
function invoke(action, n) {
  return action(n);
}
function report(n) {
  console.log(n);
}
const start = initial();
report(start);
report(combine(start, 3));
report(combine(invoke(increment, start), increment(start)));
`,
    python: `def initial():
    return 7
def increment(n):
    return n + 1
def combine(left, right):
    return left + right
def invoke(action, n):
    return action(n)
def report(n):
    print(n)
start = initial()
report(start)
report(combine(start, 3))
report(combine(invoke(increment, start), increment(start)))
`,
    go: `package main
import "fmt"

func initial() int {
    return 7
}
func increment(n int) int {
    return n + 1
}
func combine(left int, right int) int {
    return left + right
}
func invoke(action func(int) int, n int) int {
    return action(n)
}
func report(n int) {
    fmt.Println(n)
}
func main() {
    start := initial()
    report(start)
    report(combine(start, 3))
    report(combine(invoke(increment, start), increment(start)))
}
`,
    rust: `fn initial() -> i64 {
    return 7;
}
fn increment(n: i64) -> i64 {
    return n + 1;
}
fn combine(left: i64, right: i64) -> i64 {
    return left + right;
}
fn invoke(action: std::rc::Rc<dyn Fn(i64) -> i64>, n: i64) -> i64 {
    return action(n);
}
fn report(n: i64) {
    println!("{}", n);
}
fn main() {
    let start = initial();
    report(start);
    report(combine(start, 3));
    report(combine(invoke(std::rc::Rc::new(increment), start), increment(start)));
}
`,
  },
  {
    pageid: 22236,
    revision: 419279,
    stdout: '14\n8\n-8\n',
    javascript: `function add(a, b) {
  return a + b;
}
function subtract(a, b) {
  return a - b;
}
function applyPair(operation, inputs) {
  return operation(inputs[0], inputs[1]);
}
const values = [11, 3];
console.log(applyPair(add, values));
console.log(applyPair(subtract, values));
console.log(applyPair(subtract, [3, 11]));
`,
    python: `def add(a, b):
    return a + b
def subtract(a, b):
    return a - b
def apply_pair(operation, inputs):
    return operation(inputs[0], inputs[1])
values = [11, 3]
print(apply_pair(add, values))
print(apply_pair(subtract, values))
print(apply_pair(subtract, [3, 11]))
`,
    go: `package main
import "fmt"

func add(a int, b int) int {
    return a + b
}
func subtract(a int, b int) int {
    return a - b
}
func applyPair(operation func(int, int) int, inputs []int) int {
    return operation(inputs[0], inputs[1])
}
func main() {
    values := []int{11, 3}
    fmt.Println(applyPair(add, values))
    fmt.Println(applyPair(subtract, values))
    fmt.Println(applyPair(subtract, []int{3, 11}))
}
`,
    rust: `fn add(a: i64, b: i64) -> i64 {
    return a + b;
}
fn subtract(a: i64, b: i64) -> i64 {
    return a - b;
}
fn apply_pair(operation: std::rc::Rc<dyn Fn(i64, i64) -> i64>, inputs: Vec<i64>) -> i64 {
    return operation(inputs[0], inputs[1]);
}
fn main() {
    let values = vec![11, 3];
    println!("{}", apply_pair(std::rc::Rc::new(add), values.clone()));
    println!("{}", apply_pair(std::rc::Rc::new(subtract), values));
    println!("{}", apply_pair(std::rc::Rc::new(subtract), vec![3, 11]));
}
`,
  },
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
