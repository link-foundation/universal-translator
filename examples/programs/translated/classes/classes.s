    .globl main
    .section .rodata
integer_format: .asciz "%lld"
text_format: .asciz "%s"
newline_format: .asciz "\n"
text_0: .asciz "tag"
text_1: .asciz ".value"
text_2: .asciz "missing method"

    .text
.type ut_obj_new436f756e746572, @function
ut_obj_new436f756e746572:
    .set ut_obj_new436f756e746572.value, -8
    .set ut_obj_new436f756e746572.ut_obj_self, -16
    pushq %rbp
    movq %rsp, %rbp
    subq $16, %rsp
    movq %rdi, ut_obj_new436f756e746572.value(%rbp)
    call ut_bridge_map_create
    pushq %rax
    popq %rax
    movq %rax, ut_obj_new436f756e746572.ut_obj_self(%rbp)
    pushq ut_obj_new436f756e746572.ut_obj_self(%rbp)
    leaq text_0(%rip), %rdi
    movq $3, %rsi
    call ut_bridge_text_value
    pushq %rax
    pushq $0
    popq %rdx
    popq %rsi
    popq %rdi
    call ut_bridge_map_set
    pushq %rax
    addq $8, %rsp
    pushq ut_obj_new436f756e746572.ut_obj_self(%rbp)
    leaq text_1(%rip), %rdi
    movq $6, %rsi
    call ut_bridge_text_value
    pushq %rax
    pushq ut_obj_new436f756e746572.value(%rbp)
    popq %rdx
    popq %rsi
    popq %rdi
    call ut_bridge_map_set
    pushq %rax
    addq $8, %rsp
    pushq ut_obj_new436f756e746572.ut_obj_self(%rbp)
    popq %rax
    leave
    ret
.size ut_obj_new436f756e746572, .-ut_obj_new436f756e746572

.type ut_obj_body0v696e637265617365, @function
ut_obj_body0v696e637265617365:
    .set ut_obj_body0v696e637265617365.ut_obj_self, -8
    .set ut_obj_body0v696e637265617365.amount, -16
    pushq %rbp
    movq %rsp, %rbp
    subq $16, %rsp
    movq %rdi, ut_obj_body0v696e637265617365.ut_obj_self(%rbp)
    movq %rsi, ut_obj_body0v696e637265617365.amount(%rbp)
    pushq ut_obj_body0v696e637265617365.ut_obj_self(%rbp)
    leaq text_1(%rip), %rdi
    movq $6, %rsi
    call ut_bridge_text_value
    pushq %rax
    pushq ut_obj_body0v696e637265617365.ut_obj_self(%rbp)
    leaq text_1(%rip), %rdi
    movq $6, %rsi
    call ut_bridge_text_value
    pushq %rax
    popq %rsi
    popq %rdi
    call ut_bridge_map_get
    pushq %rax
    pushq ut_obj_body0v696e637265617365.amount(%rbp)
    popq %rcx
    popq %rax
    addq %rcx, %rax
    pushq %rax
    popq %rdx
    popq %rsi
    popq %rdi
    call ut_bridge_map_set
    pushq %rax
    addq $8, %rsp
    pushq $0
    popq %rax
    leave
    ret
.size ut_obj_body0v696e637265617365, .-ut_obj_body0v696e637265617365

.type ut_obj_body0r72656164, @function
ut_obj_body0r72656164:
    .set ut_obj_body0r72656164.ut_obj_self, -8
    pushq %rbp
    movq %rsp, %rbp
    subq $16, %rsp
    movq %rdi, ut_obj_body0r72656164.ut_obj_self(%rbp)
    pushq ut_obj_body0r72656164.ut_obj_self(%rbp)
    leaq text_1(%rip), %rdi
    movq $6, %rsi
    call ut_bridge_text_value
    pushq %rax
    popq %rsi
    popq %rdi
    call ut_bridge_map_get
    pushq %rax
    popq %rax
    leave
    ret
.size ut_obj_body0r72656164, .-ut_obj_body0r72656164

.type ut_obj_call696e637265617365, @function
ut_obj_call696e637265617365:
    .set ut_obj_call696e637265617365.ut_obj_self, -8
    .set ut_obj_call696e637265617365.ut_obj_arg1, -16
    pushq %rbp
    movq %rsp, %rbp
    subq $16, %rsp
    movq %rdi, ut_obj_call696e637265617365.ut_obj_self(%rbp)
    movq %rsi, ut_obj_call696e637265617365.ut_obj_arg1(%rbp)
    pushq ut_obj_call696e637265617365.ut_obj_self(%rbp)
    leaq text_0(%rip), %rdi
    movq $3, %rsi
    call ut_bridge_text_value
    pushq %rax
    popq %rsi
    popq %rdi
    call ut_bridge_map_get
    pushq %rax
    pushq $0
    popq %rcx
    popq %rax
    cmpq %rcx, %rax
    jne .Lut_obj_call696e637265617365_L1
    pushq ut_obj_call696e637265617365.ut_obj_self(%rbp)
    pushq ut_obj_call696e637265617365.ut_obj_arg1(%rbp)
    popq %rsi
    popq %rdi
    call ut_obj_body0v696e637265617365
    pushq %rax
    popq %rax
    leave
    ret
    jmp .Lut_obj_call696e637265617365_L2
.Lut_obj_call696e637265617365_L1:
.Lut_obj_call696e637265617365_L2:
    pushq ut_obj_call696e637265617365.ut_obj_self(%rbp)
    leaq text_2(%rip), %rdi
    movq $14, %rsi
    call ut_bridge_text_value
    pushq %rax
    popq %rsi
    popq %rdi
    call ut_bridge_map_get
    pushq %rax
    popq %rax
    leave
    ret
.size ut_obj_call696e637265617365, .-ut_obj_call696e637265617365

.type ut_obj_call72656164, @function
ut_obj_call72656164:
    .set ut_obj_call72656164.ut_obj_self, -8
    pushq %rbp
    movq %rsp, %rbp
    subq $16, %rsp
    movq %rdi, ut_obj_call72656164.ut_obj_self(%rbp)
    pushq ut_obj_call72656164.ut_obj_self(%rbp)
    leaq text_0(%rip), %rdi
    movq $3, %rsi
    call ut_bridge_text_value
    pushq %rax
    popq %rsi
    popq %rdi
    call ut_bridge_map_get
    pushq %rax
    pushq $0
    popq %rcx
    popq %rax
    cmpq %rcx, %rax
    jne .Lut_obj_call72656164_L1
    pushq ut_obj_call72656164.ut_obj_self(%rbp)
    popq %rdi
    call ut_obj_body0r72656164
    pushq %rax
    popq %rax
    leave
    ret
    jmp .Lut_obj_call72656164_L2
.Lut_obj_call72656164_L1:
.Lut_obj_call72656164_L2:
    pushq ut_obj_call72656164.ut_obj_self(%rbp)
    leaq text_2(%rip), %rdi
    movq $14, %rsi
    call ut_bridge_text_value
    pushq %rax
    popq %rsi
    popq %rdi
    call ut_bridge_map_get
    pushq %rax
    popq %rax
    leave
    ret
.size ut_obj_call72656164, .-ut_obj_call72656164

.type main, @function
main:
    .set main.first, -8
    .set main.second, -16
    pushq %rbp
    movq %rsp, %rbp
    subq $16, %rsp
    pushq $3
    popq %rdi
    call ut_obj_new436f756e746572
    pushq %rax
    popq %rax
    movq %rax, main.first(%rbp)
    pushq $7
    popq %rdi
    call ut_obj_new436f756e746572
    pushq %rax
    popq %rax
    movq %rax, main.second(%rbp)
    pushq main.first(%rbp)
    pushq $2
    popq %rsi
    popq %rdi
    call ut_obj_call696e637265617365
    pushq %rax
    addq $8, %rsp
    pushq main.first(%rbp)
    popq %rdi
    call ut_obj_call72656164
    pushq %rax
    popq %rdi
    call print_integer
    call print_newline
    pushq main.second(%rbp)
    popq %rdi
    call ut_obj_call72656164
    pushq %rax
    popq %rdi
    call print_integer
    call print_newline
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

ut_bridge_map_set:
    pushq %rbp
    movq %rsp, %rbp
    andq $-16, %rsp
    call ut_host_map_set@PLT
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
