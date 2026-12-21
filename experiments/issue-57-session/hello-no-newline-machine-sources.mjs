export function helloNoNewlineMachineSources(message) {
  const text = JSON.stringify(message);
  return {
    arm64: `    .global main
    .section .rodata
format: .asciz "%s"
text_0: .asciz ${text}

    .text
    .type main, %function
main:
    stp x29, x30, [sp, #-16]!
    sub sp, sp, #16
    mov x29, sp
    adrp x0, text_0
    add x0, x0, :lo12:text_0
    bl print_text
    mov x0, #0
    mov sp, x29
    add sp, sp, #16
    ldp x29, x30, [sp], #16
    ret
    .size main, .-main

print_text:
    mov x1, x0
    adrp x0, format
    add x0, x0, :lo12:format
    b printf

    .section .note.GNU-stack,"",%progbits
`,
    cil: `.assembly extern System.Runtime {}
.assembly extern System.Console {}
.assembly Greeting {}
.class public Greeting extends [System.Runtime]System.Object {
  .method public static void Main() cil managed
  {
    .entrypoint
    .maxstack 1
    ldstr ${text}
    call void [System.Console]System.Console::Write(string)
    ret
  }
}
`,
    gas: `    .section .rodata
format: .asciz "%s"
greeting: .asciz ${text}

    .text
    .globl main
    .type main, @function
main:
    pushq %rbp
    movq %rsp, %rbp
    leaq greeting(%rip), %rdi
    call print_text
    xorl %eax, %eax
    leave
    ret
    .size main, .-main

print_text:
    movq %rdi, %rsi
    leaq format(%rip), %rdi
    xorl %eax, %eax
    jmp printf@PLT

    .section .note.GNU-stack,"",@progbits
`,
    jvm: `.class public Greeting
.super java/lang/Object

.method public static main([Ljava/lang/String;)V
    .limit stack 2
    .limit locals 1
    getstatic java/lang/System/out Ljava/io/PrintStream;
    ldc ${text}
    invokevirtual java/io/PrintStream/print(Ljava/lang/String;)V
    return
.end method
`,
    llvm: `@greeting = private unnamed_addr constant [${message.length + 1} x i8] c"${message}\\00"
declare i32 @printf(ptr, ...)

define i32 @main() {
entry:
  call i32 (ptr, ...) @printf(ptr @greeting)
  ret i32 0
}
`,
    nasm: `default rel
extern printf
global main

section .rodata
format: db "%s", 0
text_0: db ${text}, 0

section .text
main:
    %push main
    push rbp
    mov rbp, rsp
    lea rdi, [text_0]
    call print_text
    xor eax, eax
    leave
    ret
    %pop

print_text:
    mov rsi, rdi
    lea rdi, [format]
    xor eax, eax
    jmp printf wrt ..plt

section .note.GNU-stack noalloc noexec nowrite progbits
`,
  };
}
