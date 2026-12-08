import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  javascriptEngine,
  rustEngine,
  verifyContract,
} from '../../scripts/check-rosetta.mjs';

const task = JSON.parse(
  await readFile(new URL('../../examples/rosetta/2331.json', import.meta.url))
);
const terms = [
  [-4, 7, 3],
  [0, 10, 5],
];
const pair = (loop) =>
  terms.map(([start, last, step]) => loop(start, last, step)).join('\n');
const classic = (declaration, output, indent = '') =>
  pair((start, last, step) => {
    const header = `for (${declaration} = ${start}; term <= ${last}; term += ${step})`;
    return `${indent}${header} {
${indent}    ${output}
${indent}}`;
  });
const csharp = `using System;

public class Progressions
{
    public static void Main()
    {
${classic('int term', 'Console.WriteLine(term);', '        ')}
    }
}
`;
const php = `<?php
${pair(
  (
    start,
    last,
    step
  ) => `for ($term = ${start}; $term <= ${last}; $term += ${step}) {
    echo $term, "\\n";
}`
)}
`;
const python = pair(
  (start, last, step) => `for term in range(${start}, ${last + 1}, ${step}):
    print(term)`
);
const scala = `object Main {
  def main(arguments: Array[String]): Unit = {
${pair(
  (start, last, step) => `    for (term <- ${start} to ${last} by ${step}) {
      println(term)
    }`
)}
  }
}
`;
export const candidateSources = {
  bash: `#!/usr/bin/env bash
${pair(
  (
    start,
    last,
    step
  ) => `for (( term = ${start}; term <= ${last}; term += ${step} )); do
    printf '%s\\n' "$term"
done`
)}
`,
  cpp: `#include <iostream>

int main() {
${classic('int term', 'std::cout << term << std::endl;', '    ')}
    return 0;
}
`,
  csharp,
  'csharp@5': csharp,
  d: `import std.stdio;

void main() {
${classic('int term', 'writeln(term);', '    ')}
}
`,
  dart: `import 'dart:io';

void main() {
${classic('int term', 'stdout.writeln(term);', '    ')}
}
`,
  fortran: `program progressions
  implicit none
  integer :: term
${pair(
  (start, last, step) => `  do term = ${start}, ${last}, ${step}
    write (*, '(I0)') term
  end do`
)}
end program progressions
`,
  groovy: `${classic('int term', 'println(term)')}
`,
  'java@1.4': `public final class Main {
    public static void main(String[] args) {
${classic('int term', 'System.out.println(term);', '        ')}
    }
}
`,
  'javascript@es5': `${classic('var term', 'console.log(term);')}
`,
  julia: `${pair(
    (start, last, step) => `for term in ${start}:${step}:${last}
    println(term)
end`
  )}
`,
  kotlin: `fun main() {
${pair(
  (start, last, step) => `    for (term in ${start}..${last} step ${step}) {
        println(term)
    }`
)}
}
`,
  matlab: `${pair(
    (start, last, step) => `for term = ${start}:${step}:${last}
    fprintf('%d\\n', term);
end`
  )}
`,
  objc: `#include <stdio.h>

int main(void) {
${classic('int term', 'printf("%d\\n", term);', '    ')}
    return 0;
}
`,
  php,
  'php@5': php,
  'python@2': python,
  'python@3.12': python,
  'python@3.13': python,
  'python@3.5': python,
  r: `${pair(
    (
      start,
      last,
      step
    ) => `for (term in base::seq.int(${start}L, ${last}L, by = ${step}L)) {
    cat(term, "\\n", sep="")
}`
  )}
`,
  ruby: `${pair(
    (start, last, step) => `(${start}..${last}).step(${step}) do |term|
  puts term
end`
  )}
`,
  rust: `fn main() {
${pair(
  (
    start,
    last,
    step
  ) => `    for term in (${start}..=${last}).step_by(${step}) {
        println!("{}", term);
    }`
)}
}
`,
  scala,
  'scala@2.9': scala,
  swift: `${pair(
    (
      start,
      last,
      step
    ) => `for term in Swift.stride(from: ${start}, through: ${last}, by: ${step}) {
    print(term)
}`
  )}
`,
};

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(resolve(process.argv[1])).href
) {
  const [binary, selection] = process.argv.slice(2);
  const engines = [javascriptEngine(), ...(binary ? [rustEngine(binary)] : [])];
  const selected = selection?.split(',') ?? Object.keys(candidateSources);
  const errors = [];
  verifyContract(
    { ...task, sources: { ...task.sources, ...candidateSources } },
    { title: 'Loops/For with a specified step' },
    engines,
    (error) => errors.push(error),
    selected
  );
  for (const error of errors) {
    console.log(error);
  }
  console.log(
    `Probed ${selected.length} candidates across ${engines.length} engines. ${errors.length} failed checks.`
  );
  process.exitCode = errors.length ? 1 : 0;
}
