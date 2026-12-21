# Count non-overlapping occurrences of a substring

    .globl main
    .section .rodata
integer_format: .asciz "%lld"
text_format: .asciz "%s"
newline_format: .asciz "\n"
text_0: .asciz "\360\237\230\200a\360\237\230\200a\360\237\230\200"
text_1: .asciz "\360\237\230\200a"
text_2: .asciz "aaaaa"
text_3: .asciz "aa"
text_4: .asciz "\360\237\230\200"
text_5: .asciz ""

    .text
.type occurrences, @function
occurrences:
    .set occurrences.haystack, -8
    .set occurrences.needle, -16
    .set occurrences.width, -24
    .set occurrences.count, -32
    .set occurrences.index, -40
    .set occurrences.size, -48
    pushq %rbp
    movq %rsp, %rbp
    subq $48, %rsp
    movq %rdi, occurrences.haystack(%rbp)
    movq %rsi, occurrences.needle(%rbp)
# @types _ text text _ _ _ _
    pushq occurrences.needle(%rbp)
    popq %rdi
    call ut_bridge_text_scalar_length
    pushq %rax
    popq %rax
    movq %rax, occurrences.width(%rbp)
    pushq occurrences.width(%rbp)
    pushq $0
    popq %rcx
    popq %rax
    cmpq %rcx, %rax
    jne .Loccurrences_L1
    pushq $0
    popq %rax
    leave
    ret
    jmp .Loccurrences_L2
.Loccurrences_L1:
.Loccurrences_L2:
    pushq $0
    popq %rax
    movq %rax, occurrences.count(%rbp)
    pushq $0
    popq %rax
    movq %rax, occurrences.index(%rbp)
    pushq occurrences.haystack(%rbp)
    popq %rdi
    call ut_bridge_text_scalar_length
    pushq %rax
    popq %rax
    movq %rax, occurrences.size(%rbp)
.Loccurrences_L3:
    pushq occurrences.index(%rbp)
    pushq occurrences.width(%rbp)
    popq %rcx
    popq %rax
    addq %rcx, %rax
    pushq %rax
    pushq occurrences.size(%rbp)
    popq %rcx
    popq %rax
    cmpq %rcx, %rax
    jg .Loccurrences_L4
    pushq occurrences.haystack(%rbp)
    pushq occurrences.index(%rbp)
    pushq occurrences.index(%rbp)
    pushq occurrences.width(%rbp)
    popq %rcx
    popq %rax
    addq %rcx, %rax
    pushq %rax
    popq %rdx
    popq %rsi
    popq %rdi
    call ut_bridge_text_scalar_slice
    pushq %rax
    pushq occurrences.needle(%rbp)
    popq %rcx
    popq %rax
    cmpq %rcx, %rax
    jne .Loccurrences_L5
    pushq occurrences.count(%rbp)
    pushq $1
    popq %rcx
    popq %rax
    addq %rcx, %rax
    pushq %rax
    popq %rax
    movq %rax, occurrences.count(%rbp)
    pushq occurrences.index(%rbp)
    pushq occurrences.width(%rbp)
    popq %rcx
    popq %rax
    addq %rcx, %rax
    pushq %rax
    popq %rax
    movq %rax, occurrences.index(%rbp)
    jmp .Loccurrences_L6
.Loccurrences_L5:
    pushq occurrences.index(%rbp)
    pushq $1
    popq %rcx
    popq %rax
    addq %rcx, %rax
    pushq %rax
    popq %rax
    movq %rax, occurrences.index(%rbp)
.Loccurrences_L6:
    jmp .Loccurrences_L3
.Loccurrences_L4:
    pushq occurrences.count(%rbp)
    popq %rax
    leave
    ret
.size occurrences, .-occurrences

.type main, @function
main:
    pushq %rbp
    movq %rsp, %rbp
    leaq text_0(%rip), %rdi
    movq $14, %rsi
    call ut_bridge_text_value
    pushq %rax
    leaq text_1(%rip), %rdi
    movq $5, %rsi
    call ut_bridge_text_value
    pushq %rax
    popq %rsi
    popq %rdi
    call occurrences
    pushq %rax
    popq %rdi
    call print_integer
    call print_newline
    leaq text_2(%rip), %rdi
    movq $5, %rsi
    call ut_bridge_text_value
    pushq %rax
    leaq text_3(%rip), %rdi
    movq $2, %rsi
    call ut_bridge_text_value
    pushq %rax
    popq %rsi
    popq %rdi
    call occurrences
    pushq %rax
    popq %rdi
    call print_integer
    call print_newline
    leaq text_4(%rip), %rdi
    movq $4, %rsi
    call ut_bridge_text_value
    pushq %rax
    leaq text_5(%rip), %rdi
    movq $0, %rsi
    call ut_bridge_text_value
    pushq %rax
    popq %rsi
    popq %rdi
    call occurrences
    pushq %rax
    popq %rdi
    call print_integer
    call print_newline
    xorl %eax, %eax
    leave
    ret
.size main, .-main

ut_bridge_text_scalar_length:
    pushq %rbp
    movq %rsp, %rbp
    andq $-16, %rsp
    call ut_host_text_scalar_length@PLT
    leave
    ret

ut_bridge_text_scalar_slice:
    pushq %rbp
    movq %rsp, %rbp
    andq $-16, %rsp
    call ut_host_text_scalar_slice@PLT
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
