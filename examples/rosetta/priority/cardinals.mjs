export const units =
  'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty thirty forty fifty sixty seventy eighty ninety hundred thousand million'.split(
    ' '
  );
export const amounts = [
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
