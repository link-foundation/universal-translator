// Avoid carrying a large immutable word list through unrelated searches.
// Preserve the binding and type. Populate the list at its sole lookup and
// release it immediately afterward, including when the lookup is in a loop.
function references(row, key) {
  return [row.test, row.value, row.output].some((expression) =>
    expression?.match(/v_cell\d+/gu)?.includes(key)
  );
}

function lateLookup(steps) {
  for (const init of steps) {
    if (
      !init.key ||
      !init.value?.startsWith("json_array('") ||
      init.value.length < 1024
    ) {
      continue;
    }
    const literals = init.value.replace(/'(?:[^']|'')*'/gu, '?');
    if (!/^json_array\(\?(?:, \?)*\)$/u.test(literals)) {
      continue;
    }
    const key = init.key;
    if (steps.some((row) => row !== init && row.key === key)) {
      continue;
    }
    const uses = steps.filter((row) => references(row, key));
    if (uses.length !== 1 || !uses[0].value?.includes(`json_extract(${key},`)) {
      continue;
    }
    const at = steps.indexOf(uses[0]);
    if (at <= steps.indexOf(init) || uses[0].next !== at + 1) {
      continue;
    }
    const empty = "json_array('')";
    return steps.flatMap((row, i) => {
      const next = row.next > at ? row.next + 2 : row.next;
      if (row === init) {
        return [{ ...row, value: empty, next }];
      }
      if (i !== at) {
        return [{ ...row, next }];
      }
      return [
        { key, value: init.value, next: i + 1 },
        { ...row, next: i + 2 },
        { key, value: empty, next },
      ];
    });
  }
  return steps;
}

// After the final print of a batch iteration, release a line that would
// otherwise be carried through the next iteration's inner loop. The first
// write must dominate every use on every subsequent pass.
function releaseLine(steps, columns) {
  const end = steps.length - 2;
  const key = steps[end]?.output;
  if (!columns.includes(key) || steps[end].next !== end + 1) {
    return steps;
  }
  const loop = steps.at(-1).next;
  const start = steps.findIndex((row) => row.key === key);
  if (
    start <= loop ||
    !steps[loop]?.test ||
    steps[loop].next !== steps.length ||
    steps[start].value !== "''"
  ) {
    return steps;
  }
  if (
    !steps.slice(loop + 1, start).some((row, i) => row.next <= loop + 1 + i)
  ) {
    return steps;
  }
  if (
    steps
      .slice(loop, start)
      .some((row, i) => references(row, key) || (i && row.next > start))
  ) {
    return steps;
  }
  if (steps.at(-1).key === key || references(steps.at(-1), key)) {
    return steps;
  }
  return steps.flatMap((row, i) => {
    if (i === end) {
      return [row, { key, value: "''", next: end + 2 }];
    }
    return [{ ...row, next: row.next > end ? row.next + 1 : row.next }];
  });
}

// Estimate work between prints for a counted loop whose bound is read
// from a literal batch. This is a cost heuristic only. Both readers still
// simulate the entire plan against the unchanged execution limits.
function largeBatch(steps) {
  return steps.some((row, i) => {
    const match = /^\(v_cell\d+ < (v_cell\d+)\)$/u.exec(row.test);
    if (!match || steps[row.next - 1]?.next !== i) {
      return false;
    }
    const length = steps.find((s) => s.key === match[1])?.value;
    const table = /^json_extract\((v_cell\d+),/u.exec(length);
    if (!table) {
      return false;
    }
    const source = steps.find((s) => s.key === table[1])?.value;
    if (!/^json_array\(\d+(?:, \d+)*\)$/u.test(source)) {
      return false;
    }
    const max = Math.max(...source.slice(11, -1).split(', ').map(Number));
    // A single stale 64-character result can exhaust the 64M storage budget.
    return max * (row.next - i) > 1_000_000;
  });
}

export function releasePayload(steps, columns) {
  const compact = lateLookup(steps);
  if (compact === steps && !largeBatch(steps)) {
    return steps;
  }
  const reduced = releaseLine(compact, columns);
  return reduced.length <= 128 && reduced.length * columns.length <= 4096
    ? reduced
    : steps;
}
