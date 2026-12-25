import controlledProfiles from '../../examples/rosetta/priority/controlled-profiles.json' with { type: 'json' };
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { assembleWat } from '../../examples/programs/run-wasm.mjs';
import { naturalLanguage } from '../../js/src/natural/catalog.js';
import { helloNoNewlineMachineSources } from './hello-no-newline-machine-sources.mjs';

const file = (name) =>
  new URL(`../../examples/rosetta/hello-no-newline/${name}`, import.meta.url);
const java = await readFile(file('Main.java'), 'utf8');
const wat = await readFile(file('hello.wat'), 'utf8');
const message = 'Goodbye, World!';
const literal = JSON.stringify(message);
const python = `print(${literal}, end="")
`;
const python2 = `import sys

sys.stdout.write(${literal})
`;
const csharp = `using System;

public class Greeting {
    public static void Main() {
        Console.Write(${literal});
    }
}
`;
const scala = `object Main {
    def main(args: Array[String]): Unit = {
        print(${literal})
    }
}
`;
const cMain = `int main(void) {
    printf("%s", ${literal});
    return 0;
}
`;
const lua = `io.write(${literal})
`;
const php = `<?php
echo ${literal};
`;
const swift = `print(${literal}, terminator: "")
`;
const js = `process.stdout.write(${literal});
`;

const sources = {
  ada: await readFile(file('main.adb'), 'utf8'),
  bash: `printf '%s' ${literal}
`,
  c: `#include <stdio.h>

${cMain}`,
  cpp: `#include <iostream>

int main() {
    std::cout << ${literal};
    return 0;
}
`,
  csharp,
  'csharp@5': csharp,
  d: `import std.stdio;

void main() {
    write(${literal});
}
`,
  dart: `import 'dart:io';

void main() {
    stdout.write(${literal});
}
`,
  fortran: `program greeting
    write (*, '(A)', advance='no') '${message}'
end program greeting
`,
  gml: await readFile(file('greeting.gml'), 'utf8'),
  go: `package main

import "fmt"

func main() {
    fmt.Print(${literal})
}
`,
  groovy: `print ${literal}
`,
  java,
  'java@1.4': java,
  'javascript@es5': js,
  julia: `print(${literal})
`,
  kotlin: `fun main() {
    print(${literal})
}
`,
  lean: `def main : IO Unit := IO.print ${literal}
`,
  lua,
  'lua@5.1': lua,
  matlab: `fprintf('%s', '${message}');
`,
  nim: `stdout.write(${literal})
`,
  objc: `#import <stdio.h>

${cMain}`,
  pascal: `program Greeting;
begin
    write('${message}');
end.
`,
  perl: `print ${literal};
`,
  php,
  'php@5': php,
  python,
  'python@2': python2,
  'python@3.12': python,
  'python@3.13': python,
  'python@3.5': python,
  r: `cat(${literal})
`,
  rocq: `From Stdlib Require Import String.
Open Scope string_scope.
Eval compute in ${literal}.
`,
  ruby: `print ${literal}
`,
  rust: `fn main() {
    print!("{}", ${literal});
}
`,
  scala,
  'scala@2.9': scala,
  sql: await readFile(file('greeting.sql'), 'utf8'),
  swift,
  'swift@1': `print(${literal})\n`,
  typescript: `const greeting: string = ${literal};
process.stdout.write(greeting);
`,
  vb: `Module Greeting
    Sub Main()
        System.Console.Write(${literal})
    End Sub
End Module
`,
  wat,
  zig: await readFile(file('greeting.zig'), 'utf8'),
  ...helloNoNewlineMachineSources(message),
};

for (const id of controlledProfiles) {
  const { templates, quotes, sentenceEnd } = naturalLanguage(id);
  const text = `${quotes[0]}${message}${quotes[1]}`;
  const statement = templates.print[0].replace('{value}', text);
  sources[id] =
    `${statement[0].toUpperCase()}${statement.slice(1)}${sentenceEnd}\n`;
}

const directory = await mkdtemp(join(tmpdir(), 'rosetta-no-newline-'));
let javaClass;
try {
  execFileSync(process.env.JAVAC || 'javac', [
    // Preserve Java 8 bytecode for the fixtures on newer JDKs.
    '-Xlint:-options',
    '--release',
    '8',
    '-g:none',
    '-d',
    directory,
    fileURLToPath(file('Main.java')),
  ]);
  javaClass = await readFile(join(directory, 'Main.class'));
} finally {
  await rm(directory, { recursive: true, force: true });
}
const wasm = assembleWat(fileURLToPath(file('hello.wat')));
const contract = {
  revision: 415862,
  source: js,
  sources,
  runs: [{ stdout: message }],
  binaries: {
    wasm: [wasm.toString('base64')],
    'jvm-class': [javaClass.toString('base64')],
  },
};
const path = new URL('../../examples/rosetta/7485.json', import.meta.url);
if (process.argv.includes('--check')) {
  const existing = JSON.parse(await readFile(path, 'utf8'));
  assert.deepEqual(existing, contract, 'The greeting fixture is stale');
} else {
  await writeFile(path, `${JSON.stringify(contract, null, 2)}\n`);
}
