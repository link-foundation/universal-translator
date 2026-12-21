import { pack } from './packed.mjs';

// A, B and C have permanent addresses 1, 2 and 3. After the operation
// dump all fields, including those of the detached node on removal.
function edit(pageid, revision, double, removing) {
  const name = removing ? 'removeAfter' : 'insertAfter';
  const base = double ? 100 : 10;
  const before = removing ? [3, 0, 2] : [2, 0, 0];
  const back = removing ? [0, 3, 1] : [0, 1, 0];
  const initial = pack(
    before.map((v, i) => (double ? v + back[i] * 10 : v)),
    base
  );
  const links = removing ? [2, 0, 0] : [3, 0, 2];
  const expected = links.flatMap((v, i) =>
    double ? [links.indexOf(i + 1) + 1, v] : [v]
  );
  const change = removing
    ? `const node = next;
  let field = 1;
  for (let j = 1; j < node; j++) {
    field *= ${base};
  }
  const record = Math.trunc(arena / field) % ${base};
  const successor = record % 10;
  arena -= field * record;
  arena += place * (successor - node);`
    : `let field = 1;
  for (let j = 1; j < node; j++) {
    field *= ${base};
  }
  const successor = next;
  arena += field * (${double ? 'left * 10 + ' : ''}successor);
  arena += place * (node - successor);`;
  const restore = double
    ? `
  if (successor > 0) {
    let right = 10;
    for (let k = 1; k < successor; k++) {
      right *= 100;
    }
    const old = Math.trunc(arena / right) % 10;
    arena += right * (${removing ? 'left' : 'node'} - old);
  }`
    : '';
  const extra = removing ? '' : ', node';
  const js = `function ${name}(arena, left${extra}) {
  let place = 1;
  for (let i = 1; i < left; i++) {
    place *= ${base};
  }
  const next = Math.trunc(arena / place) % 10;
  ${change}${restore}
  return arena;
}
let result = ${name}(${initial}, 1${removing ? '' : ', 3'});
for (let index = 1; index <= 3; index++) {${double ? '\n  console.log(Math.trunc(result / 10) % 10);' : ''}
  console.log(result % 10);
  result = Math.trunc(result / ${base});
}`;

  const python = editColumn(before, removing, double);
  return { pageid, revision, expected, js, python };
}

function editColumn(before, removing, double) {
  // Independent column layout. Reconstruct previous links by inverting
  // the changed forward pointers, including the null predecessor at A.
  const mutation = removing ? `node = following` : `node = 3`;
  const replace = removing
    ? `record = links // field
successor = record % 10
drop = field * successor
links = links - drop
update = successor * offset`
    : `extra = field * following
links = links + extra
update = node * offset`;
  const invert = double
    ? `
    column = links
    previous = 0
    source = 1
    while source <= 3:
        destination = column % 10
        if destination == address:
            previous = source
        column = column // 10
        source = source + 1
    print(previous)`
    : '';
  return `links = ${pack(before, 10)}
left = 1
index = 1
offset = 1
while index < left:
    offset = offset * 10
    index = index + 1
column = links // offset
following = column % 10
old = following * offset
links = links - old
${mutation}
field = 1
index = 1
while index < node:
    field = field * 10
    index = index + 1
${replace}
links = links + update
output = links
address = 1
while address <= 3:${invert}
    pointer = output % 10
    print(pointer)
    output = output // 10
    address = address + 1`;
}

export const insertSingle = edit(460, 418474, false, false);
export const insertDouble = edit(518, 418486, true, false);
export const removeSingle = edit(11475, 420761, false, true);
export const removeDouble = edit(13052, 420690, true, true);
