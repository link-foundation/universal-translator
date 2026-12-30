// Linux LP64. For cross execution set QEMU_X86_64 or QEMU_AARCH64.
// The caller keeps the table and immutable cell pointers live. A lookup can
// return NULL. A successful read still counts that cell as one output.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createTranslator } from '../../js/src/index.js';

function host(eager) {
  return `typedef __SIZE_TYPE__ size_t;
typedef void *(*Lookup)(void *record, const char *field);
extern size_t project_people(void **rows, size_t count, Lookup lookup, void **output${eager ? '' : ', size_t index'});
static size_t calls;
static void *lookup(void *record, const char *field) {
    calls++;
    if (field[0]!='a'||field[1]!='g'||field[2]!='e'||field[3]) return &calls;
    return *(void **)record;
}
int main(void) {
    int old=19, updated=41;
    void *first=&old, *second=0, *rows[]={&first,&second}, *out[]={&updated,&updated};
${
  eager
    ? `    if (project_people(0,0,lookup,0)!=0 || calls) return 1;
    if (project_people(rows,2,lookup,out)!=2 || calls!=2) return 2;
    first=&updated;
    if (out[0]!=&old || out[1]) return 3;`
    : `    if (project_people(rows,2,lookup,out,2) || calls || out[0]!=&updated) return 4;
    if (project_people(rows,2,lookup,out,1)!=1 || calls!=1 || out[0]) return 5;
    if (project_people(rows,2,lookup,out,0)!=1 || calls!=2 || out[0]!=&old) return 6;
    first=&updated;
    if (project_people(rows,2,lookup,out,0)!=1 || calls!=3 || out[0]!=&updated) return 7;`
}
    return 0;
}`;
}

// Link a freestanding Linux entry point to avoid requiring cross sysroots.
const targets = {
  x64: ['x86_64', 'call main; mov %eax, %edi; mov $60, %eax; syscall'],
  arm64: ['aarch64', 'bl main; mov x8, #93; svc #0'],
};
const translator = createTranslator();
const selected = process.argv.slice(2);
for (const id of ['nasm', 'gas', 'arm64', 'llvm']) {
  if (selected.length && !selected.includes(id)) {
    continue;
  }
  const arch = id === 'llvm' ? process.arch : id === 'arm64' ? 'arm64' : 'x64';
  const [machine, start] = targets[arch];
  const clang = ['-target', `${machine}-linux-gnu`];
  for (const [source, from] of [
    ['SELECT age FROM people;', 'sql'],
    ['from person in people select person.age;', 'csharp'],
  ]) {
    const cwd = mkdtempSync(join(tmpdir(), 'selection-'));
    const run = (command, args) =>
      execFileSync(command, args, { cwd, stdio: 'inherit' });
    try {
      const file = id === 'llvm' ? 'project.ll' : 'project.s';
      writeFileSync(join(cwd, file), translator.translate(source, from, id));
      writeFileSync(join(cwd, 'main.c'), host(from === 'sql'));
      writeFileSync(
        join(cwd, 'start.s'),
        `.text\n.globl _start\n_start:\n    ${start}\n`
      );
      if (id === 'nasm') {
        run('nasm', ['-f', 'elf64', file, '-o', 'project.o']);
      } else {
        run('clang', [
          ...clang,
          ...(id === 'llvm' ? ['-Wno-override-module'] : []),
          '-c',
          file,
          '-o',
          'project.o',
        ]);
      }
      run('clang', [
        ...clang,
        '-fuse-ld=lld',
        '-nostdlib',
        '-ffreestanding',
        '-static',
        '-fno-stack-protector',
        'main.c',
        'start.s',
        'project.o',
        '-o',
        'test',
      ]);
      if (arch === process.arch) {
        run(join(cwd, 'test'), []);
      } else {
        run(process.env[`QEMU_${machine.toUpperCase()}`] ?? `qemu-${machine}`, [
          './test',
        ]);
      }
      console.log(`${from} to ${id} passed`);
    } finally {
      rmSync(cwd, { recursive: true, force: true });
    }
  }
}
