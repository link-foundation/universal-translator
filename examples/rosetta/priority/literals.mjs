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

// Use exactly representable fractions so all four native print styles agree.
export const floatingLiterals = {
  pageid: 6131,
  revision: 415911,
  stdout: '0.5\n1.25\n31.25\n0.125\n10.25\n3.75\n0.0625\n-2.5\n',
  javascript: `console.log(.5);
console.log(125.e-2);
console.log(3_1.2_5);
console.log(1.25E-1);
console.log(10.25);
console.log(375e-0_2);
console.log(.0625);
console.log(-2.5);
`,
  python: `print(.50)
print(1_25.e-2)
print(31.25)
print(125E-3)
print(1.025e+1)
print(3.75e+0_0)
print(.06_25)
print(-.25E1)
`,
  go: `package main

import "fmt"

func main() {
    fmt.Println(0X.8P+0)
    fmt.Println(125.e-2)
    fmt.Println(0x_1.f_4p+0_4)
    fmt.Println(0x1.p-3)
    fmt.Println(010.25)
    fmt.Println(3_75e-2)
    fmt.Println(0x1p-4)
    fmt.Println(-.25E1)
}
`,
  rust: `fn main() {
    println!("{}", 0.5_f64);
    println!("{}", 1.25f64);
    println!("{}", 3_1.2_5);
    println!("{}", 1_25e-3);
    println!("{}", 1025E-02_f64);
    println!("{}", 3.75e+0_0);
    println!("{}", 6.25e-2f64);
    println!("{}", -2.5);
}
`,
};
