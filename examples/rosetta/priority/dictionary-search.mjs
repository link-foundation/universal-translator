// The pinned file is sorted. Search in place, keeping the array local to main
// so a target with value parameters never copies it once per candidate.
export function indent(text, spaces) {
  return text.replace(/^/gmu, ' '.repeat(spaces));
}

export function lookup(key, print) {
  return {
    javascript: `let ${key}Low = 0;
let ${key}High = size;
while (${key}Low < ${key}High) {
  const ${key}Mid = Math.trunc((${key}Low + ${key}High) / 2);
  if (ut_scalar_compare(words[${key}Mid], ${key}) < 0) {
    ${key}Low = ${key}Mid + 1;
  } else {
    ${key}High = ${key}Mid;
  }
}
if (${key}Low < size && ut_scalar_compare(words[${key}Low], ${key}) === 0) {
${indent(print.javascript, 2)}
}`,
    python: `${key}_first = 0
${key}_last = size - 1
while ${key}_first <= ${key}_last:
    ${key}_mid = (${key}_first + ${key}_last) // 2
    ${key}_cmp = ut_scalar_compare(${key}, words[${key}_mid])
    if ${key}_cmp == 0:
${indent(print.python, 8)}
        ${key}_first = size
    elif ${key}_cmp < 0:
        ${key}_last = ${key}_mid - 1
    else:
        ${key}_first = ${key}_mid + 1`,
    go: `${key}Start := 0
${key}End := size
for ${key}Start < ${key}End {
    ${key}Pos := ${key}Start + (${key}End - ${key}Start) / 2
    ${key}Order := ut_scalar_compare(words[${key}Pos], ${key})
    if ${key}Order == 0 {
${indent(print.go, 8)}
        ${key}End = ${key}Start
    } else if ${key}Order < 0 {
        ${key}Start = ${key}Pos + 1
    } else {
        ${key}End = ${key}Pos
    }
}`,
    rust: `let mut ${key}_lo = 0;
let mut ${key}_hi = size;
while ${key}_lo < ${key}_hi {
    let ${key}_at = (${key}_hi + ${key}_lo) / 2;
    if ut_scalar_compare(&${key}, &words[${key}_at as usize]) < 0 {
        ${key}_hi = ${key}_at;
    } else {
        ${key}_lo = ${key}_at + 1;
    }
}
if ${key}_lo > 0 && ut_scalar_compare(&words[(${key}_lo - 1) as usize], &${key}) == 0 {
${indent(print.rust, 4)}
}`,
  };
}
