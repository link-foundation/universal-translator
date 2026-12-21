// Inputs are signed integers, one per line. The contract excludes a zero
// divisor. Print the reciprocal exactly for a negative exponent.
const pairs = [
  [7, 3],
  [-7, 3],
  [7, -3],
  [-7, -3],
  [0, 5],
  [-12, 2],
  [2, 10],
  [2, -4],
  [-2, 4],
  [0, 3],
  [-3, 1],
];
export const arithmetic = {
  pageid: 504,
  revision: 419820,
  runs: pairs.map(([a, b]) => {
    const n = BigInt(a);
    const d = BigInt(b);
    const power = n ** BigInt(Math.abs(b));
    return {
      input: `${a}\n${b}\n`,
      stdout: [
        a + b,
        a - b,
        a * b,
        'quotient toward zero',
        n / d,
        'remainder signed like dividend',
        n % d,
        b < 0 ? `1/${power}` : power,
        'divmod',
        n / d,
        n % d,
        '',
      ].join('\n'),
    };
  }),
  javascript: `const x = lineTotal(readLine());
const y = lineTotal(readLine());
console.log(x + y);
console.log(x - y);
console.log(x * y);
let numerator = x;
let denominator = y;
if (x < 0) numerator = -x;
if (y < 0) denominator = -y;
let quotient = Math.trunc(numerator / denominator);
if (x < 0) quotient = 0 - quotient;
if (y < 0) quotient = 0 - quotient;
const remainder = x - quotient * y;
console.log("quotient toward zero");
console.log(quotient);
console.log("remainder signed like dividend");
console.log(remainder);
let power = 1;
let factor = x;
let count = denominator;
while (count > 0) {
  if (count % 2 === 1) power *= factor;
  count = Math.trunc(count / 2);
  if (count > 0) factor *= factor;
}
if (y < 0) {
  console.log(\`1/\${power}\`);
} else {
  console.log(power);
}
console.log("divmod");
console.log(quotient);
console.log(remainder);`,
  python: `a = line_total(read_line())
b = line_total(read_line())
print(a + b)
print(a - b)
print(a * b)
dividend = a
divisor = b
if a < 0:
    dividend = -a
if b < 0:
    divisor = -b
q = dividend // divisor
r = dividend % divisor
if a < 0:
    q = 0 - q
    r = 0 - r
if b < 0:
    q = 0 - q
print("quotient toward zero")
print(q)
print("remainder signed like dividend")
print(r)
result = 1
for i in range(divisor):
    result *= a
if b < 0:
    print(f"1/{result}")
else:
    print(result)
print("divmod")
print(q)
print(r)`,
  go: `func main() {
    left := lineTotal(utReadLine())
    right := lineTotal(utReadLine())
    fmt.Println(left + right)
    fmt.Println(left - right)
    fmt.Println(left * right)
    top := left
    bottom := right
    if top < 0 {
        top = -top
    }
    if bottom < 0 {
        bottom = -bottom
    }
    whole := top / bottom
    rest := top % bottom
    if left < 0 {
        rest = 0 - rest
        whole = 0 - whole
    }
    if right < 0 {
        whole = 0 - whole
    }
    fmt.Println("quotient toward zero")
    fmt.Println(whole)
    fmt.Println("remainder signed like dividend")
    fmt.Println(rest)
    answer := 1
    for exponent := bottom; exponent > 0; exponent-- {
        answer *= left
    }
    if right < 0 {
        fmt.Println(fmt.Sprintf("1/%d", answer))
    } else {
        fmt.Println(answer)
    }
    fmt.Println("divmod")
    fmt.Println(whole)
    fmt.Println(rest)
}`,
  rust: `fn main() {
    let first = read_line();
    let second = read_line();
    let a = line_total(&first);
    let b = line_total(&second);
    println!("{}", a + b);
    println!("{}", a - b);
    println!("{}", a * b);
    let mut x = a;
    let mut y = b;
    let mut sign = 1;
    if x < 0 {
        x = -x;
        sign = -sign;
    }
    if y < 0 {
        y = -y;
        sign = -sign;
    }
    let mut q = x / y;
    if sign < 0 {
        q = 0 - q;
    }
    let r = a - q * b;
    println!("quotient toward zero");
    println!("{}", q);
    println!("remainder signed like dividend");
    println!("{}", r);
    let mut product: i64 = 1;
    while y > 0 {
        product *= a;
        y -= 1;
    }
    if b < 0 {
        println!("1/{}", product);
    } else {
        println!("{}", product);
    }
    println!("divmod");
    println!("{}", q);
    println!("{}", r);
}`,
};
