    .globl main
    .section .rodata
integer_format: .asciz "%lld"
text_format: .asciz "%s"
newline_format: .asciz "\n"
text_0: .asciz "red"
text_1: .asciz "blue"
text_2: .asciz "amber"
text_3: .asciz " "

    .text
.type main, @function
main:
    .set main.colors, -8
    .set main.keys, -16
    .set main.index, -24
    .set main.key, -32
    pushq %rbp
    movq %rsp, %rbp
    subq $32, %rsp
# @types _ _ array<text> _ text
    call ut_bridge_map_create
    pushq %rax
    popq %rax
    movq %rax, main.colors(%rbp)
    pushq main.colors(%rbp)
    leaq text_0(%rip), %rdi
    movq $3, %rsi
    call ut_bridge_text_value
    pushq %rax
    pushq $3
    popq %rdx
    popq %rsi
    popq %rdi
    call ut_bridge_map_set
    pushq %rax
    addq $8, %rsp
    pushq main.colors(%rbp)
    leaq text_1(%rip), %rdi
    movq $4, %rsi
    call ut_bridge_text_value
    pushq %rax
    pushq $2
    popq %rdx
    popq %rsi
    popq %rdi
    call ut_bridge_map_set
    pushq %rax
    addq $8, %rsp
    pushq main.colors(%rbp)
    leaq text_2(%rip), %rdi
    movq $5, %rsi
    call ut_bridge_text_value
    pushq %rax
    pushq $1
    popq %rdx
    popq %rsi
    popq %rdi
    call ut_bridge_map_set
    pushq %rax
    addq $8, %rsp
    pushq main.colors(%rbp)
    popq %rdi
    call ut_bridge_map_keys
    pushq %rax
    popq %rax
    movq %rax, main.keys(%rbp)
    pushq $0
    popq %rax
    movq %rax, main.index(%rbp)
.Lmain_L1:
    pushq main.index(%rbp)
    pushq main.keys(%rbp)
    popq %rax
    pushq -8(%rax)
    popq %rcx
    popq %rax
    cmpq %rcx, %rax
    jge .Lmain_L2
    pushq main.keys(%rbp)
    pushq main.index(%rbp)
    popq %rcx
    popq %rax
    pushq (%rax,%rcx,8)
    popq %rax
    movq %rax, main.key(%rbp)
    pushq main.key(%rbp)
    popq %rdi
    call ut_bridge_print_text_value
    leaq text_3(%rip), %rdi
    call print_text
    pushq main.colors(%rbp)
    pushq main.key(%rbp)
    popq %rsi
    popq %rdi
    call ut_bridge_map_get
    pushq %rax
    popq %rdi
    call print_integer
    call print_newline
    pushq main.index(%rbp)
    pushq $1
    popq %rcx
    popq %rax
    addq %rcx, %rax
    pushq %rax
    popq %rax
    movq %rax, main.index(%rbp)
    jmp .Lmain_L1
.Lmain_L2:
    xorl %eax, %eax
    leave
    ret
.size main, .-main

ut_bridge_map_create:
    pushq %rbp
    movq %rsp, %rbp
    andq $-16, %rsp
    call ut_host_map_create@PLT
    leave
    ret

ut_bridge_map_get:
    pushq %rbp
    movq %rsp, %rbp
    andq $-16, %rsp
    call ut_host_map_get@PLT
    leave
    ret

ut_bridge_map_keys:
    pushq %rbp
    movq %rsp, %rbp
    andq $-16, %rsp
    call ut_host_map_keys@PLT
    leave
    ret

ut_bridge_map_set:
    pushq %rbp
    movq %rsp, %rbp
    andq $-16, %rsp
    call ut_host_map_set@PLT
    leave
    ret

ut_bridge_print_text_value:
    pushq %rbp
    movq %rsp, %rbp
    andq $-16, %rsp
    call ut_host_print_text_value@PLT
    leave
    ret

ut_bridge_text_value:
    pushq %rbp
    movq %rsp, %rbp
    andq $-16, %rsp
    call ut_host_text_value@PLT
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
