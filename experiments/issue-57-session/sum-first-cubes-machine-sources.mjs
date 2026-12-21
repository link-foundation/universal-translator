function replace(source, old, updated) {
  if (!source.includes(old)) {
    throw new Error(`Missing template fragment: ${old}`);
  }
  return source.replace(old, updated);
}

function x64CubeSum(template, nasm) {
  const variable = (name) => (nasm ? `%$${name}` : `main.${name}(%rbp)`);
  const push = nasm ? 'push' : 'pushq';
  const zero = nasm ? '0' : '$0';
  const triangle = variable('triangle');
  const term = variable('course');
  const registry = nasm
    ? '    %define %$course qword [rbp - 8]'
    : '    .set main.course, -8';
  const declaration = nasm
    ? '    %define %$triangle qword [rbp - 16]'
    : '    .set main.triangle, -16';
  const label = nasm ? '.cross_zero:' : '.Lmain_cross_zero:';
  const initialize = nasm
    ? `    ${push} ${zero}\n    pop rax\n    mov ${triangle}, rax\n`
    : `    ${push} ${zero}\n    popq %rax\n    movq %rax, ${triangle}\n`;
  const oldOutput = nasm
    ? `    ${push} ${term}\n    pop rdi\n    call print_integer`
    : `    ${push} ${term}\n    popq %rdi\n    call print_integer`;
  const output = nasm
    ? `    push ${triangle}
    push ${term}
    pop rcx
    pop rax
    add rax, rcx
    push rax
    pop rax
    mov ${triangle}, rax
    push ${triangle}
    push ${triangle}
    pop rcx
    pop rax
    imul rax, rcx
    push rax
    pop rdi
    call print_integer`
    : `    pushq ${triangle}
    pushq ${term}
    popq %rcx
    popq %rax
    addq %rcx, %rax
    pushq %rax
    popq %rax
    movq %rax, ${triangle}
    pushq ${triangle}
    pushq ${triangle}
    popq %rcx
    popq %rax
    imulq %rcx, %rax
    pushq %rax
    popq %rdi
    call print_integer`;
  const fifty = nasm ? '50' : '$50';
  const subtract = nasm ? 'sub rax, rcx' : 'subq %rcx, %rax';
  const add = nasm ? 'add rax, rcx' : 'addq %rcx, %rax';
  const changes = [
    [registry, `${registry}\n${declaration}`],
    [`${push} ${zero}`, `${push} ${fifty}`],
    [`${push} ${nasm ? '10' : '$10'}`, `${push} ${zero}`],
    [label, `${initialize}${label}`],
    ['    jl ', '    jge '],
    [oldOutput, output],
    [subtract, add],
  ];
  return changes.reduce(
    (source, [before, after]) => replace(source, before, after),
    template
  );
}

function armCubeSum(template) {
  const term = 'main.course';
  const triangle = 'main.triangle';
  const push = '    str x0, [sp, #-16]!';
  const load = (name) => `    ldr x0, [x29, #${name}]\n${push}`;
  const save = (name) => `    ldr x0, [sp], #16\n    str x0, [x29, #${name}]`;
  const calculate = (operator) => `    ldr x1, [sp], #16
    ldr x0, [sp], #16
    ${operator} x0, x0, x1
${push}`;
  const output = `${load(triangle)}
${load(term)}
${calculate('add')}
${save(triangle)}
${load(triangle)}
${load(triangle)}
${calculate('mul')}
    ldr x0, [sp], #16
    bl print_integer`;
  const label = '.Lmain_cross_zero:';
  const init = `    mov x0, #0\n${push}\n${save(triangle)}`;
  const changes = [
    [`.set ${term}, 0`, `.set ${term}, 0\n    .set ${triangle}, 8`],
    ['mov x0, #0', 'mov x0, #50'],
    ['mov x0, #10', 'mov x0, #0'],
    [label, `${init}\n${label}`],
    ['b.lt ', 'b.ge '],
    [`${load(term)}\n    ldr x0, [sp], #16\n    bl print_integer`, output],
    ['sub x0, x0, x1', 'add x0, x0, x1'],
  ];
  return changes.reduce(
    (source, [before, after]) => replace(source, before, after),
    template
  );
}

function cilCubeSum(template) {
  return `${template.split('        .maxstack')[0]}        .maxstack 2
        .locals init (int64 term, int64 triangle)
        ldc.i8 0
        stloc 0
        ldc.i8 0
        stloc 1
      Guard:
        ldloc 0
        ldc.i8 50
        bge Done
        ldloc 1
        ldloc 0
        add
        stloc 1
        ldloc 1
        ldloc 1
        mul
        call void [System.Console]System.Console::WriteLine(int64)
        ldloc 0
        ldc.i8 1
        add
        stloc 0
        br Guard
      Done:
        ret
    }
}
`;
}

const jvm = `.class public CubeSums
.super java/lang/Object

.method public static main([Ljava/lang/String;)V
    .limit stack 5
    .limit locals 7
    .var 1 is term J
    .var 3 is triangle J
    .var 5 is square J
    ldc2_w 0
    lstore 1
    ldc2_w 0
    lstore 3
guard:
    lload 1
    ldc2_w 50
    lcmp
    ifge done
    lload 3
    lload 1
    ladd
    lstore 3
    lload 3
    lload 3
    lmul
    lstore 5
    getstatic java/lang/System/out Ljava/io/PrintStream;
    lload 5
    invokevirtual java/io/PrintStream/println(J)V
    lload 1
    ldc2_w 1
    ladd
    lstore 1
    goto guard
done:
    return
.end method
`;

const llvm = String.raw`@line_format = private constant [6 x i8] c"%lld\0A\00"
declare i32 @printf(ptr, ...)

define i32 @main() {
entry:
  %term.addr = alloca i64
  %triangle.addr = alloca i64
  store i64 0, ptr %term.addr
  store i64 0, ptr %triangle.addr
  br label %guard
guard:
  %term = load i64, ptr %term.addr
  %past_end = icmp sge i64 %term, 50
  br i1 %past_end, label %done, label %output
output:
  %prior = load i64, ptr %triangle.addr
  %current = load i64, ptr %term.addr
  %triangle = add i64 %prior, %current
  store i64 %triangle, ptr %triangle.addr
  %left = load i64, ptr %triangle.addr
  %right = load i64, ptr %triangle.addr
  %square = mul i64 %left, %right
  call i32 (ptr, ...) @printf(ptr @line_format, i64 %square)
  %index = load i64, ptr %term.addr
  %next = add i64 %index, 1
  store i64 %next, ptr %term.addr
  br label %guard
done:
  ret i32 0
}
`;

export function machineCubeSums(sources) {
  return {
    arm64: armCubeSum(sources.arm64),
    cil: cilCubeSum(sources.cil),
    gas: x64CubeSum(sources.gas, false),
    jvm,
    llvm,
    nasm: x64CubeSum(sources.nasm, true),
  };
}
