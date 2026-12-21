// A PHP 5 array stores each integer in a hash table entry. Pair adjacent
// sieve flags in one entry, using place values 1 and 2. Only a fixed,
// non-escaping zero buffer whose stores are all literal ones qualifies.
// Keep the independent Python recipe intact for the other profiles.
const number = (n) => ['number', String(n)];
const one = number(1);
const two = number(2);
const binary = (op, left, right) => [op, { left, right }];
const half = (n) => binary('integer-divide', n, two);
const parity = (n) => binary('remainder', n, two);
const unit = (index) => binary('add', one, parity(index));
const word = (array, index) => ['element', { array, index: half(index) }];
const flag = (array, index) =>
  parity(binary('integer-divide', word(array, index), unit(index)));

const literal = (term, n) => term[0] === 'number' && term[1] === String(n);
const scalar = ([key]) => key === 'number' || key === 'name';
// The emitted expressions use the index more than once.
const simple = (index) =>
  scalar(index) ||
  (index[0] === 'integer-divide' &&
    scalar(index[1].left) &&
    literal(index[1].right, 2));

function sieve([depth, key, a], next) {
  if (
    depth !== 1 ||
    key !== 'declare' ||
    a.name[0] !== 'name' ||
    a.value[0] !== 'new-array' ||
    !literal(a.value[1].fill, 0) ||
    next?.[1] !== 'set-element' ||
    next[2].name[1] !== a.name[1] ||
    !literal(next[2].index, 0)
  ) {
    return false;
  }
  const { length } = a.value[1];
  return (
    length[0] === 'add' &&
    length[1].left[0] === 'name' &&
    literal(length[1].right, 1)
  );
}

function packed(rows, declaration) {
  const name = declaration[2].name;
  const same = (term) => term[0] === 'name' && term[1] === name[1];
  let safe = true;
  function replace(term) {
    const [key, a] = term;
    if (same(term)) {
      safe = false;
    }
    if (key === 'element' && same(a.array) && simple(a.index)) {
      return flag(name, a.index);
    }
    if (typeof a !== 'object') {
      return term;
    }
    return [key, Array.isArray(a) ? a.map(replace) : fields(a)];
  }
  function fields(a) {
    return Object.fromEntries(
      Object.entries(a).map(([k, v]) => [k, replace(v)])
    );
  }
  const result = [];
  for (const row of rows) {
    const [depth, key, a] = row;
    if (row === declaration) {
      const { length, fill } = a.value[1];
      const size = binary('add', half(length[1].left), one);
      result.push([
        depth,
        key,
        { name, value: ['new-array', { length: size, fill }] },
      ]);
    } else if (key === 'set-element' && same(a.name)) {
      if (!simple(a.index) || !literal(a.value, 1)) {
        return rows;
      }
      // Multiple primes may mark the same composite. Only set a clear bit.
      const condition = binary('equal', flag(name, a.index), number(0));
      const value = binary('add', word(name, a.index), unit(a.index));
      result.push(
        [depth, 'if', { condition }],
        [depth + 1, key, { name, index: half(a.index), value }]
      );
    } else {
      result.push([depth, key, fields(a)]);
    }
  }
  return safe ? result : rows;
}

export function pairedFlags(rows) {
  const declaration = rows.find((row, i) => sieve(row, rows[i + 1]));
  return declaration ? packed(rows, declaration) : rows;
}
