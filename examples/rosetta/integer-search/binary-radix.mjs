// Both examples have five fractional digits in each representation.
export const binaryRadix = {
  pageid: 9907,
  revision: 420656,
  expected: [1011101011, 1190625],
  js: `const decimal = 2334375;
let magnitude = Math.trunc(decimal * 32 / 100000);
let place = 512;
let binary = 0;
while (place > 0) {
 binary = binary * 10 + Math.trunc(magnitude / place);
 magnitude = magnitude % place;
 place = Math.trunc(place / 2);
}
console.log(binary);
let input = 101111101;
let value = 0;
let weight = 3125;
while (input > 0) {
 value += input % 10 * weight;
 weight *= 2;
 input = Math.trunc(input / 10);
}
console.log(value);`,
  python: `whole = 23
fraction = 34375
place = 1
output = 0
while whole > 0:
    bit = whole % 2
    delta = bit * place
    output = output + delta
    whole = whole // 2
    place = place * 10
count = 0
while count < 5:
    fraction = fraction * 2
    bit = fraction // 100000
    fraction = fraction % 100000
    output = output * 10
    output = output + bit
    count = count + 1
print(output)
digits = 101111101
place = 100000000
value = 0
while place > 0:
    bit = digits // place
    digits = digits % place
    value = value * 2
    value = value + bit
    place = place // 10
scaled = value * 100000
result = scaled // 32
print(result)`,
};
