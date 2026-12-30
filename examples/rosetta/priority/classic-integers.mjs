// Independent solutions to standalone Rosetta exercises. Use the reference
// calls for their arguments, never for their results. A sample loop lets the
// same arithmetic run for every call, including negative arguments and zero.
function samples(callee, parameters, body) {
  return (python) => {
    const calls = python
      .split('\n')
      .filter((line) => line.startsWith('print('));
    if (!calls.length) {
      throw new Error(`Missing calls to ${callee}`);
    }
    const assignments = calls.map((line, index) => {
      const prefix = `print(${callee}(`;
      const values = line.slice(prefix.length, -2).split(', ');
      if (
        !line.startsWith(prefix) ||
        !line.endsWith('))') ||
        values.length !== parameters.length ||
        values.some((v) => !/^[-]?\d+$/u.test(v))
      ) {
        throw new Error(`Unexpected sample call: ${line}`);
      }
      return [
        `    if sample == ${index}:`,
        ...parameters.map(
          (p, i) => `        ${p} = ${values[i].replace(/^-/u, '0 - ')}`
        ),
      ].join('\n');
    });
    return [
      'sample = 0',
      `while sample < ${calls.length}:`,
      ...assignments,
      ...body
        .trim()
        .split('\n')
        .map((line) => `    ${line}`),
      '    sample = sample + 1',
    ].join('\n');
  };
}

export const classicIntegers = new Map([
  [
    1170,
    () => `width = 1
while width <= 5:
    column = 0
    while column < width:
        print("*", end="")
        column = column + 1
    print("")
    width = width + 1`,
  ],
  [
    2710,
    () => `count = 0
while count < 5:
    print("ha", end="")
    count = count + 1
print("")
count = 0
while count < 3:
    print("*", end="")
    count = count + 1
print("")`,
  ],
  [
    563,
    () => `number = 1
while number <= 100:
    third = number % 3
    fifth = number % 5
    if third == 0:
        if fifth == 0:
            print("FizzBuzz")
        if fifth != 0:
            print("Fizz")
    if third != 0:
        if fifth == 0:
            print("Buzz")
        if fifth != 0:
            print(number)
    number = number + 1`,
  ],
  [
    8088,
    samples(
      'parity',
      ['number'],
      `rest = number % 2
if rest == 0:
    print("even")
if rest != 0:
    print("odd")`
    ),
  ],
  [
    5330,
    samples(
      'classification',
      ['year'],
      `century = year % 100
if century == 0:
    rest = year % 400
if century != 0:
    rest = year % 4
if rest == 0:
    print("leap")
if rest != 0:
    print("common")`
    ),
  ],
  [
    1175,
    () => `number = 0
number = number + 1
print(number)
rest = number % 6
while rest != 0:
    number = number + 1
    print(number)
    rest = number % 6`,
  ],
  [
    1181,
    () => `term = 10
while 0 <= term:
    print(term)
    term = term - 1`,
  ],
  [
    2331,
    () => `term = 0 - 4
while term < 8:
    print(term)
    term = term + 3
multiple = 0
while multiple < 11:
    print(multiple)
    multiple = multiple + 5`,
  ],
  [
    13628,
    () => `term = 0
total = 0
while term < 50:
    square = term * term
    cube = square * term
    total = total + cube
    print(total)
    term = term + 1`,
  ],
  [
    1022,
    samples(
      'fibonacci',
      ['index'],
      `first = 0
second = 1
while index > 0:
    following = first + second
    first = second
    second = following
    index = index - 1
print(first)`
    ),
  ],
  [
    1331,
    samples(
      'factorial',
      ['number'],
      `result = 1
while number > 1:
    result = result * number
    number = number - 1
print(result)`
    ),
  ],
  [
    790,
    samples(
      'gcd',
      ['first', 'second'],
      `if first < 0:
    first = 0 - first
if second < 0:
    second = 0 - second
while second != 0:
    rest = first % second
    first = second
    second = rest
print(first)`
    ),
  ],
  [
    8845,
    samples(
      'sum_base_digits',
      ['number', 'radix'],
      `total = 0
while number > 0:
    digit = number % radix
    total = total + digit
    number = number // radix
print(total)`
    ),
  ],
  [
    564,
    () => `door = 1
while door <= 100:
    state = 0
    divisor = 1
    while divisor <= door:
        rest = door % divisor
        if rest == 0:
            state = 1 - state
        divisor = divisor + 1
    if state == 1:
        print(door)
    door = door + 1`,
  ],

  // Guard the remaining statements in dialects without loop continuation.
  [
    1185,
    () => `current = 1
while current <= 10:
    rest = current % 5
    if rest == 0:
        print(current)
    if rest != 0:
        print(current, end="")
        print(", ", end="")
    current = current + 1`,
  ],
]);
