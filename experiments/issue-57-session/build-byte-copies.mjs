// Independent File input/output programs evaluate the destination first,
// then pass the read result directly to the writer, with no mutable locals.
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import runtime from '../../data/runtime/runtime-operations.json' with { type: 'json' };
import { inputProvers } from './input-provers.mjs';

const operations = ['text_value', 'read_file_bytes', 'write_file_bytes'];

function x86(nasm) {
  const prologue = nasm
    ? `default rel
${operations.map((name) => `extern ut_host_${name}`).join('\n')}
global main
section .data
text_0: db "output.txt", 0
text_1: db "input.txt", 0
section .text
main:
    %push main
    push rbp
    mov rbp, rsp`
    : `    .globl main
    .section .rodata
text_0: .asciz "output.txt"
text_1: .asciz "input.txt"
    .text
.type main, @function
main:
    pushq %rbp
    movq %rsp, %rbp`;
  const path = (index, length) =>
    nasm
      ? `    lea rdi, [text_${index}]
    mov rsi, ${length}
    call ut_bridge_text_value
    push rax`
      : `    leaq text_${index}(%rip), %rdi
    movq $${length}, %rsi
    call ut_bridge_text_value
    pushq %rax`;
  const instructions = nasm
    ? `    pop rdi
    call ut_bridge_read_file_bytes
    push rax
    pop rsi
    pop rdi
    call ut_bridge_write_file_bytes
    push rax
    add rsp, 8
    xor eax, eax
    leave
    ret
    %pop`
    : `    popq %rdi
    call ut_bridge_read_file_bytes
    pushq %rax
    popq %rsi
    popq %rdi
    call ut_bridge_write_file_bytes
    pushq %rax
    addq $8, %rsp
    xorl %eax, %eax
    leave
    ret
.size main, .-main`;
  const bridges = operations.map(
    (name) => `ut_bridge_${name}:
    ${nasm ? 'push rbp\n    mov rbp, rsp\n    and rsp, -16' : 'pushq %rbp\n    movq %rsp, %rbp\n    andq $-16, %rsp'}
    call ut_host_${name}${nasm ? ' wrt ..plt' : '@PLT'}
    leave
    ret`
  );
  return [
    prologue,
    path(0, 10),
    path(1, 9),
    instructions,
    ...bridges,
    nasm
      ? 'section .note.GNU-stack noalloc noexec nowrite progbits'
      : '    .section .note.GNU-stack,"",@progbits',
    '',
  ].join('\n');
}

const scala = `object Main {
    def main(args: Array[String]): Unit = {
        CommonLibrary.writeFileBytes("output.txt", CommonLibrary.readFileBytes("input.txt"))
    }
}
`;
const copies = {
  sql: `CREATE TEMP TABLE ut_io(status INTEGER NOT NULL);
INSERT INTO ut_io VALUES(writefile('output.txt',readfile('input.txt')));
`,
  ...inputProvers(16),
  zig: `const common_library = @import("common_library.zig");

pub fn main() void {
    defer common_library.releaseInput();
    common_library.writeFileBytes("output.txt", common_library.readFileBytes("input.txt"));
}
`,
  gml: `// Universal Translator I/O operation: ut_read_file_bytes
${runtime.gml.ReadFileBytes.replaceAll('@NAME@', 'ut_read_file_bytes')}

// Universal Translator I/O operation: ut_write_file_bytes
${runtime.gml.WriteFileBytes.replaceAll('@NAME@', 'ut_write_file_bytes')}

ut_write_file_bytes("output.txt", ut_read_file_bytes("input.txt"));
`,
  matlab: `1;
source(fullfile(fileparts(mfilename('fullpath')), 'common_library.m'));
write_file_bytes('output.txt', read_file_bytes('input.txt'));
`,
  c: `#include "common_library.h"

int main(void) {
    write_file_bytes("output.txt", read_file_bytes("input.txt"));
}
`,
  bash: `#!/usr/bin/env bash
source "$(dirname "$0")/common_library.sh"
read_file_bytes 'input.txt'
write_file_bytes 'output.txt' "\${REPLY_BYTES[*]}"
`,
  objc: `#import "CommonLibrary.h"

int main(void) {
    writeFileBytes("output.txt", readFileBytes("input.txt"));
    return 0;
}
`,
  ada: `with Common_Library; use Common_Library;
procedure Main is
begin
    Write_File_Bytes ("output.txt", Read_File_Bytes ("input.txt"));
end Main;
`,
  fortran: `program copy_file
    use common_library
    implicit none
    call write_file_bytes('output.txt', read_file_bytes('input.txt'))
end program copy_file
`,
  pascal: `program CopyFile;
uses CommonLibrary;
begin
    WriteFileBytes('output.txt', ReadFileBytes('input.txt'));
end.
`,
  'javascript@es5': `var utCommon = require('./common-library.cjs');
utCommon.writeFileBytes("output.txt", utCommon.readFileBytes("input.txt"));
`,
  scala,
  'scala@2.9': scala,
  groovy:
    'CommonLibrary.writeFileBytes("output.txt", CommonLibrary.readFileBytes("input.txt"))\n',
  go: `package main

func main() {
\tutWriteFileBytes("output.txt", utReadFileBytes("input.txt"))
}
`,
  'swift@1': 'utWriteFileBytes("output.txt", utReadFileBytes("input.txt"))\n',
  swift: 'utWriteFileBytes("output.txt", utReadFileBytes("input.txt"))\n',
  kotlin: `fun main() {
    utWriteFileBytes("output.txt", utReadFileBytes("input.txt"))
}
`,
  perl: `use strict;
use warnings;
require "common_library.pl";

write_file_bytes("output.txt", read_file_bytes("input.txt"));
`,
  vb: `Module Program
    Sub Main()
        CommonLibrary.WriteFileBytes("output.txt", CommonLibrary.ReadFileBytes("input.txt"))
    End Sub
End Module
`,
  'java@1.4': `class Main {
    public static void main(String[] args) {
        CommonLibrary.writeFileBytes("output.txt", CommonLibrary.readFileBytes("input.txt"));
    }
}
`,
  llvm: `declare i64 @ut_host_text_value(ptr, i64)
declare ptr @ut_host_read_file_bytes(i64)
declare i64 @ut_host_write_file_bytes(i64, ptr)

@text.0 = private constant [11 x i8] c"output.txt\\00"
@text.1 = private constant [10 x i8] c"input.txt\\00"

define i32 @main() {
entry:
    %destination = call i64 @ut_host_text_value(ptr @text.0, i64 10)
    %source = call i64 @ut_host_text_value(ptr @text.1, i64 9)
    %data = call ptr @ut_host_read_file_bytes(i64 %source)
    %copied = call i64 @ut_host_write_file_bytes(i64 %destination, ptr %data)
    ret i32 0
}
`,
  nasm: x86(true),
  gas: x86(false),
  arm64: `    .global main
    .section .rodata
text_0: .asciz "output.txt"
text_1: .asciz "input.txt"
    .text
.type main, %function
main:
    stp x29, x30, [sp, #-16]!
    sub sp, sp, #0
    mov x29, sp
    adrp x0, text_0
    add x0, x0, :lo12:text_0
    ldr x1, =10
    bl ut_host_text_value
    str x0, [sp, #-16]!
    adrp x0, text_1
    add x0, x0, :lo12:text_1
    ldr x1, =9
    bl ut_host_text_value
    str x0, [sp, #-16]!
    ldr x0, [sp], #16
    bl ut_host_read_file_bytes
    str x0, [sp, #-16]!
    ldr x1, [sp], #16
    ldr x0, [sp], #16
    bl ut_host_write_file_bytes
    str x0, [sp, #-16]!
    add sp, sp, #16
    mov x0, #0
    mov sp, x29
    add sp, sp, #0
    ldp x29, x30, [sp], #16
    ret
.size main, .-main
    .section .note.GNU-stack,"",%progbits
`,
  jvm: `.class public Program
.super java/lang/Object
.method public static main([Ljava/lang/String;)V
    .limit stack 4
    .limit locals 1
    ldc "output.txt"
    invokestatic MachineHostIO/text_value(Ljava/lang/String;)J
    ldc "input.txt"
    invokestatic MachineHostIO/text_value(Ljava/lang/String;)J
    invokestatic MachineHostIO/read_file_bytes(J)[J
    invokestatic MachineHostIO/write_file_bytes(J[J)J
    pop2
    return
.end method
`,
  cil: `.assembly extern System.Runtime { .publickeytoken = (B0 3F 5F 7F 11 D5 0A 3A) .ver 4:0:0:0 }
.assembly extern MachineHostIO { }
.assembly Program { }
.class public abstract sealed auto ansi Program
  extends [System.Runtime]System.Object
{
    .method public static void Main() cil managed
    {
        .entrypoint
        .maxstack 2
        ldstr "output.txt"
        call int64 [MachineHostIO]MachineHostIO::text_value(string)
        ldstr "input.txt"
        call int64 [MachineHostIO]MachineHostIO::text_value(string)
        call int64[] [MachineHostIO]MachineHostIO::read_file_bytes(int64)
        call int64 [MachineHostIO]MachineHostIO::write_file_bytes(int64, int64[])
        pop
        ret
    }
}
`,
};

const file = new URL('../../examples/rosetta/16.json', import.meta.url);
const task = JSON.parse(await readFile(file));
assert.equal(task.revision, 420389);
if (process.argv.includes('--check')) {
  for (const [id, source] of Object.entries(copies)) {
    assert.equal(task.sources[id], source, id);
  }
} else {
  Object.assign(task.sources, copies);
  await writeFile(file, `${JSON.stringify(task, null, 2)}\n`);
}
console.log('Checked', Object.keys(copies).length, 'independent byte copies');
