    .globl main
    .section .rodata
integer_format: .asciz "%lld"
text_format: .asciz "%s"
newline_format: .asciz "\n"

    .text
.type main, @function
main:
    .set main.stack, -8
    pushq %rbp
    movq %rsp, %rbp
    subq $16, %rsp
    call ut_bridge_stack_create
    pushq %rax
    popq %rax
    movq %rax, main.stack(%rbp)
    pushq main.stack(%rbp)
    pushq $1
    popq %rsi
    popq %rdi
    call ut_bridge_stack_push
    pushq %rax
    addq $8, %rsp
    pushq main.stack(%rbp)
    pushq $2
    popq %rsi
    popq %rdi
    call ut_bridge_stack_push
    pushq %rax
    addq $8, %rsp
    pushq main.stack(%rbp)
    popq %rdi
    call ut_bridge_stack_peek
    pushq %rax
    popq %rdi
    call print_integer
    call print_newline
    pushq main.stack(%rbp)
    popq %rdi
    call ut_bridge_stack_pop
    pushq %rax
    popq %rdi
    call print_integer
    call print_newline
    pushq main.stack(%rbp)
    popq %rdi
    call ut_bridge_stack_pop
    pushq %rax
    popq %rdi
    call print_integer
    call print_newline
    pushq main.stack(%rbp)
    popq %rdi
    call ut_bridge_stack_size
    pushq %rax
    popq %rdi
    call print_integer
    call print_newline
    xorl %eax, %eax
    leave
    ret
.size main, .-main

ut_bridge_stack_create:
    pushq %rbp
    movq %rsp, %rbp
    andq $-16, %rsp
    call ut_host_stack_create@PLT
    leave
    ret

ut_bridge_stack_peek:
    pushq %rbp
    movq %rsp, %rbp
    andq $-16, %rsp
    call ut_host_stack_peek@PLT
    leave
    ret

ut_bridge_stack_pop:
    pushq %rbp
    movq %rsp, %rbp
    andq $-16, %rsp
    call ut_host_stack_pop@PLT
    leave
    ret

ut_bridge_stack_push:
    pushq %rbp
    movq %rsp, %rbp
    andq $-16, %rsp
    call ut_host_stack_push@PLT
    leave
    ret

ut_bridge_stack_size:
    pushq %rbp
    movq %rsp, %rbp
    andq $-16, %rsp
    call ut_host_stack_size@PLT
    leave
    ret

print_integer:
    pushq %rbp
    movq %rsp, %rbp
    andq $-16, %rsp
    movq %rdi, %rsi
    leaq integer_format(%rip), %rdi
    xorl %eax, %eax
    call printf@PLT
    leave
    ret

print_text:
    pushq %rbp
    movq %rsp, %rbp
    andq $-16, %rsp
    movq %rdi, %rsi
    leaq text_format(%rip), %rdi
    xorl %eax, %eax
    call printf@PLT
    leave
    ret

print_newline:
    pushq %rbp
    movq %rsp, %rbp
    andq $-16, %rsp
    leaq newline_format(%rip), %rdi
    xorl %eax, %eax
    call printf@PLT
    leave
    ret

    .section .note.GNU-stack,"",@progbits
