// The compiler reads each numeral. No string conversion or evaluation.
export const literals = {
  pageid: 1667,
  revision: 412883,
  stdout: '42\n42\n42\n42\n1000000\n255\n',
  javascript: `console.log(42);
console.log(0b10_1010);
console.log(0O52);
console.log(0x2a);
console.log(1_000_000);
console.log(0Xf_F);
`,
  python: `print(42)
print(0B_101010)
print(0o_52)
print(0X2A)
print(1000_000)
print(0xff)
`,
  go: `package main

import "fmt"

func main() {
    fmt.Println(42)
    fmt.Println(0b_10_1010)
    fmt.Println(052)
    fmt.Println(0x_2A)
    fmt.Println(1_000_000)
    fmt.Println(0O377)
}
`,
  rust: `fn main() {
    println!("{}", 42usize);
    println!("{}", 0b101010_i64);
    println!("{}", 0o52usize);
    println!("{}", 0x_2a);
    println!("{}", 1_000_000i64);
    println!("{}", 0xff_i64);
}
`,
};
