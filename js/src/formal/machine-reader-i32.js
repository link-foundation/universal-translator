// Keep all intermediates in the signed i32 range, including on C targets.
const min = -2147483648;

export function i32Procedure(name, slotNames, code, parameterCount = 2) {
  return { name, parameterCount, slotNames, returns: true, comments: [], code };
}

function when(label, inverse, left, right, code) {
  const skip = `skip_${label}`;
  const done = `done_${label}`;
  return [
    ...left,
    ...right,
    ['compare-jump', inverse, skip],
    ...code,
    ['jump', done],
    ['label', skip],
    ['label', done],
  ];
}

const low31 = (slot) => [
  ['load', slot],
  ['push', min],
  ['arithmetic', 'subtract'],
  ['store', slot],
];

const divideByTwo = (slot) => [
  ['load', slot],
  ['push', 2],
  ['arithmetic', 'divide'],
  ['store', slot],
];

const parity = (slot) => [
  ['load', slot],
  ['push', 2],
  ['arithmetic', 'remainder'],
];

export function i32MultiplyProcedure(name, add) {
  const code = [
    ['push', 0],
    ['store', 2],
    ...when(
      'unsigned_multiplier',
      'greaterOrEqual',
      [['load', 1]],
      [['push', 0]],
      [
        // The top bit contributes 2^31 only if the other factor is odd.
        ...when(
          'sign_contribution',
          'equal',
          parity(0),
          [['push', 0]],
          [
            ['push', min],
            ['store', 2],
          ]
        ),
        ...low31(1),
      ]
    ),
    ['label', 'multiply_next'],
    ['load', 1],
    ['push', 0],
    ['compare-jump', 'equal', 'multiply_done'],
    ...when(
      'add_factor',
      'equal',
      parity(1),
      [['push', 0]],
      [
        ['load', 2],
        ['load', 0],
        ['call', add, 2],
        ['store', 2],
      ]
    ),
    ...divideByTwo(1),
    ['load', 0],
    ['load', 0],
    ['call', add, 2],
    ['store', 0],
    ['jump', 'multiply_next'],
    ['label', 'multiply_done'],
    ['load', 2],
    ['return'],
  ];
  return i32Procedure(name, ['first', 'second', 'product'], code);
}

export function i32AndProcedure(name) {
  const code = [
    ['push', 0],
    ['store', 2],
    ...when(
      'unsigned_first',
      'greaterOrEqual',
      [['load', 0]],
      [['push', 0]],
      [
        ...when(
          'sign_bit',
          'greaterOrEqual',
          [['load', 1]],
          [['push', 0]],
          [
            ['push', min],
            ['store', 2],
          ]
        ),
        ...low31(0),
      ]
    ),
    ...when(
      'unsigned_second',
      'greaterOrEqual',
      [['load', 1]],
      [['push', 0]],
      low31(1)
    ),
    ['push', 1073741824],
    ['store', 3],
    ['label', 'and_next'],
    ['load', 3],
    ['push', 0],
    ['compare-jump', 'equal', 'and_done'],
    ...when(
      'first_bit',
      'less',
      [['load', 0]],
      [['load', 3]],
      [
        ['load', 0],
        ['load', 3],
        ['arithmetic', 'subtract'],
        ['store', 0],
        ...when(
          'keep_bit',
          'less',
          [['load', 1]],
          [['load', 3]],
          [
            ['load', 2],
            ['load', 3],
            ['arithmetic', 'add'],
            ['store', 2],
          ]
        ),
      ]
    ),
    ...when(
      'second_bit',
      'less',
      [['load', 1]],
      [['load', 3]],
      [
        ['load', 1],
        ['load', 3],
        ['arithmetic', 'subtract'],
        ['store', 1],
      ]
    ),
    ...divideByTwo(3),
    ['jump', 'and_next'],
    ['label', 'and_done'],
    ['load', 2],
    ['return'],
  ];
  return i32Procedure(name, ['first', 'second', 'intersection', 'place'], code);
}

// Keep the signed remainder modulo 2^31. An odd quotient contributes
// exactly the sign bit, in either direction. Avoid a 2^32 literal on
// targets with narrow integers, and normalize a JS negative zero.
export function i32WrapProcedure(name, add) {
  return i32Procedure(
    name,
    ['wide', 'quotient', 'low'],
    [
      ['load', 0],
      ['push', min],
      ['arithmetic', 'divide'],
      ['store', 1],
      ['load', 0],
      ['push', min],
      ['arithmetic', 'remainder'],
      ['store', 2],
      ...when(
        'odd',
        'equal',
        parity(1),
        [['push', 0]],
        [
          ['load', 2],
          ['push', min],
          ['call', add, 2],
          ['store', 2],
        ]
      ),
      ['load', 2],
      ['push', 0],
      ['arithmetic', 'add'],
      ['return'],
    ],
    1
  );
}
