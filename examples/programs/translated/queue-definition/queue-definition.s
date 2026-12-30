    .globl main
    .section .rodata
integer_format: .asciz "%lld"
text_format: .asciz "%s"
newline_format: .asciz "\n"

    .text
.type main, @function
main:
    .set main.queue, -8
    pushq %rbp
    movq %rsp, %rbp
    subq $16, %rsp
    call ut_bridge_queue_create
    pushq %rax
    popq %rax
    movq %rax, main.queue(%rbp)
    pushq main.queue(%rbp)
    pushq $1
    popq %rsi
    popq %rdi
    call ut_bridge_queue_enqueue
    pushq %rax
    addq $8, %rsp
    pushq main.queue(%rbp)
    pushq $2
    popq %rsi
    popq %rdi
    call ut_bridge_queue_enqueue
    pushq %rax
    addq $8, %rsp
    pushq main.queue(%rbp)
    popq %rdi
    call ut_bridge_queue_peek
    pushq %rax
    popq %rdi
    call print_integer
    call print_newline
    pushq main.queue(%rbp)
    popq %rdi
    call ut_bridge_queue_dequeue
    pushq %rax
    popq %rdi
    call print_integer
    call print_newline
    pushq main.queue(%rbp)
    popq %rdi
    call ut_bridge_queue_dequeue
    pushq %rax
    popq %rdi
    call print_integer
    call print_newline
    pushq main.queue(%rbp)
    popq %rdi
    call ut_bridge_queue_size
    pushq %rax
    popq %rdi
    call print_integer
    call print_newline
    xorl %eax, %eax
    leave
    ret
.size main, .-main

ut_bridge_queue_create:
    pushq %rbp
    movq %rsp, %rbp
    andq $-16, %rsp
    call ut_host_queue_create@PLT
    leave
    ret

ut_bridge_queue_dequeue:
    pushq %rbp
    movq %rsp, %rbp
    andq $-16, %rsp
    call ut_host_queue_dequeue@PLT
    leave
    ret

ut_bridge_queue_enqueue:
    pushq %rbp
    movq %rsp, %rbp
    andq $-16, %rsp
    call ut_host_queue_enqueue@PLT
    leave
    ret

ut_bridge_queue_peek:
    pushq %rbp
    movq %rsp, %rbp
    andq $-16, %rsp
    call ut_host_queue_peek@PLT
    leave
    ret

ut_bridge_queue_size:
    pushq %rbp
    movq %rsp, %rbp
    andq $-16, %rsp
    call ut_host_queue_size@PLT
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
