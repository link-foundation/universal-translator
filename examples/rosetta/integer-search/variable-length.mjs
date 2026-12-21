// Big-endian seven-bit groups. Store the first output octet at the
// low end of the word so the fourth octet fits even in signed int32.
export const variableLength = {
  pageid: 5978,
  revision: 418319,
  expected: [4, 129, 128, 128, 0, 2097152, 1, 3, 255, 255, 127, 2097151, 1],
  js: `for (let index = 0; index < 2; index++) {
  const input = 2097152 - index;
  let number = input;
  let bytes = number % 128;
  let size = 1;
  number = Math.trunc(number / 128);
  while (number > 0) {
    bytes = bytes * 256 + 128 + number % 128;
    number = Math.trunc(number / 128);
    size++;
  }
  console.log(size);
  let more = 1;
  let decoded = 0;
  while (more > 0) {
    const octet = bytes % 256;
    bytes = Math.trunc(bytes / 256);
    console.log(octet);
    decoded = decoded * 128 + octet % 128;
    more = Math.trunc(octet / 128);
  }
  let same = 0;
  if (decoded === input) {
    same = 1;
  }
  console.log(decoded);
  console.log(same);
}`,
  // Find the highest significant power, then encode from left to right.
  python: `input = 2097152
while input > 2097150:
    scale = 1
    count = 1
    high = input // 128
    while scale <= high:
        scale = scale * 128
        count = count + 1
    print(count)
    pending = input
    buffer = 0
    weight = 1
    while scale > 0:
        byte = pending // scale
        pending = pending % scale
        if scale > 1:
            byte = byte + 128
        contribution = byte * weight
        buffer = buffer + contribution
        scale = scale // 128
        if scale > 0:
            weight = weight * 256
    result = 0
    finished = 0
    while finished == 0:
        code = buffer % 256
        buffer = buffer // 256
        print(code)
        if code < 128:
            finished = 1
        if code > 127:
            code = code - 128
        result = result * 128
        result = result + code
    print(result)
    valid = 0
    if input == result:
        valid = 1
    print(valid)
    input = input - 1`,
};
