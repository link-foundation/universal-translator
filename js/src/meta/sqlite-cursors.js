// A stack is mutable, but the next cursor comes from a separate depth
// variable. Require the push and pop steps in order. bounded() still
// executes every transition and checks all indices, values and budgets.
function stackPop(body, position) {
  const { key, value } = body[position];
  if (value.kind !== 'Index' || value.index.kind !== 'Name') {
    return false;
  }
  const top = value.index.name;
  const moves = (row, operator) =>
    row?.key === top &&
    row.value.kind === 'Binary' &&
    row.value.operator === operator &&
    row.value.left.kind === 'Name' &&
    row.value.left.name === top &&
    row.value.right.kind === 'Number' &&
    row.value.right.value === 1;
  return (
    key !== top &&
    moves(body[position - 1], 'subtract') &&
    body.every(
      (row, i) =>
        row.key !== value.array.name ||
        (row.value.kind === 'IndexAssignment' &&
          row.value.index.kind === 'Name' &&
          row.value.index.name === top &&
          moves(body[i + 1], 'add'))
    )
  );
}

// A frequency table can drive a loop when every mutation is a unit
// increment at the bucket selected by the cursor. As with a
// stack, shape alone cannot prove termination. bounded() checks the run.
function frequencyRead(body, position) {
  const { key, value } = body[position];
  if (
    value.kind !== 'Index' ||
    value.index.kind !== 'Name' ||
    value.index.name === key
  ) {
    return false;
  }
  const table = value.array.name;
  // SQL readback can repeat the read and specialize the zero branch.
  const bucket = (v) =>
    (v.kind === 'Name' && v.name === key) ||
    (v.kind === 'Number' && v.value === 0);
  return body.every((row) => {
    if (row.key === key) {
      return (
        row.value.kind === 'Index' &&
        row.value.array.name === table &&
        row.value.index.kind === 'Name' &&
        row.value.index.name === value.index.name
      );
    }
    if (row.key !== table) {
      return true;
    }
    const write = row.value;
    const sum = write.value;
    return (
      write.kind === 'IndexAssignment' &&
      bucket(write.index) &&
      sum.kind === 'Binary' &&
      sum.operator === 'add' &&
      sum.left.kind === 'Index' &&
      sum.left.array.name === table &&
      bucket(sum.left.index) &&
      sum.left.index.kind === write.index.kind &&
      sum.right.kind === 'Number' &&
      sum.right.value === 1
    );
  });
}

// Union-find path halving first links a node to its grandparent, then
// follows that updated link. Only recognize the two consecutive steps.
// bounded() still checks every dereference and the transition limit.
function pathHalving(body, position) {
  if (body.length !== 2 || position !== 1) {
    return false;
  }
  const [{ key: table, value: write }, { key: cursor, value: read }] = body;
  const atCursor = (n) => n.kind === 'Name' && n.name === cursor;
  const link = (n) => n.kind === 'Index' && n.array.name === table;
  return (
    write?.kind === 'IndexAssignment' &&
    atCursor(write.index) &&
    link(write.value) &&
    link(write.value.index) &&
    atCursor(write.value.index.index) &&
    link(read) &&
    atCursor(read.index)
  );
}

export function trackedRead(body, position) {
  return (
    stackPop(body, position) ||
    frequencyRead(body, position) ||
    pathHalving(body, position)
  );
}
