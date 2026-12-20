// The same caller receives two functions, so neither the name nor the
// operation can be inlined into the definition of twice.
export const callbacks = [
  {
    pageid: 245,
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
];

export function callbackFixture({ revision, javascript, python, go, rust }) {
  return {
    revision,
    scope: 'priority',
    source: javascript,
    sources: { python, go, rust },
    runs: [{ input: '', stdout: '81\n5\n16\n0\n' }],
  };
}
