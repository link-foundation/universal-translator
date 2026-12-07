    .globl main
    .section .rodata
number_format: .asciz "%lld"
newline_format: .asciz "\n"

    .text
.type step, @function
step:
    .set step.value, -8
    .set step.machine_saved_value_1, -16
    pushq %rbp
    movq %rsp, %rbp
    subq $16, %rsp
    movq %rdi, step.value(%rbp)
    movq %rsi, step.machine_saved_value_1(%rbp)
    pushq step.value(%rbp)
    pushq step.machine_saved_value_1(%rbp)
    popq %rcx
    popq %rax
    addq %rcx, %rax
    pushq %rax
    pushq $100
    popq %rax
    movq %rax, step.value(%rbp)
    popq %rax
    leave
    ret
.size step, .-step

.type main, @function
main:
    pushq %rbp
    movq %rsp, %rbp
    pushq $40
    pushq $2
    popq %rsi
    popq %rdi
    call step
    pushq %rax
    popq %rdi
    call print_integer
    call print_newline
    xorl %eax, %eax
    leave
    ret
.size main, .-main

print_integer:
    movq %rdi, %rsi
    leaq number_format(%rip), %rdi
    xorl %eax, %eax
    jmp printf@PLT

print_newline:
    leaq newline_format(%rip), %rdi
    xorl %eax, %eax
    jmp printf@PLT

    .section .note.GNU-stack,"",@progbits
