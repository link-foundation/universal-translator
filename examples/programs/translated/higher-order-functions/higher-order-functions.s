    .globl main
    .section .rodata
integer_format: .asciz "%lld"
text_format: .asciz "%s"
newline_format: .asciz "\n"
text_0: .asciz "tag"

    .text
.type ut_fn_apply, @function
ut_fn_apply:
    .set ut_fn_apply.ut_fn_env, -8
    .set ut_fn_apply.ut_fn_arg, -16
    pushq %rbp
    movq %rsp, %rbp
    subq $16, %rsp
    movq %rdi, ut_fn_apply.ut_fn_env(%rbp)
    movq %rsi, ut_fn_apply.ut_fn_arg(%rbp)
    pushq ut_fn_apply.ut_fn_env(%rbp)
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
    jne .Lut_fn_apply_L1
    pushq ut_fn_apply.ut_fn_env(%rbp)
    pushq ut_fn_apply.ut_fn_arg(%rbp)
    popq %rsi
    popq %rdi
    call ut_fn_eval0
    pushq %rax
    popq %rax
    leave
    ret
    jmp .Lut_fn_apply_L2
.Lut_fn_apply_L1:
.Lut_fn_apply_L2:
    pushq ut_fn_apply.ut_fn_env(%rbp)
    leaq text_0(%rip), %rdi
    movq $3, %rsi
    call ut_bridge_text_value
    pushq %rax
    popq %rsi
    popq %rdi
    call ut_bridge_map_get
    pushq %rax
    pushq $1
    popq %rcx
    popq %rax
    cmpq %rcx, %rax
    jne .Lut_fn_apply_L3
    pushq ut_fn_apply.ut_fn_arg(%rbp)
    popq %rdi
    call double
    pushq %rax
    popq %rax
    leave
    ret
    jmp .Lut_fn_apply_L4
.Lut_fn_apply_L3:
.Lut_fn_apply_L4:
    pushq $0
    popq %rax
    leave
    ret
.size ut_fn_apply, .-ut_fn_apply

.type ut_fn_make0, @function
ut_fn_make0:
    .set ut_fn_make0.ut_fn_env, -8
    pushq %rbp
    movq %rsp, %rbp
    subq $16, %rsp
    call ut_bridge_map_create
    pushq %rax
    popq %rax
    movq %rax, ut_fn_make0.ut_fn_env(%rbp)
    pushq ut_fn_make0.ut_fn_env(%rbp)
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
    pushq ut_fn_make0.ut_fn_env(%rbp)
    popq %rax
    leave
    ret
.size ut_fn_make0, .-ut_fn_make0

.type ut_fn_make1, @function
ut_fn_make1:
    .set ut_fn_make1.ut_fn_env, -8
    pushq %rbp
    movq %rsp, %rbp
    subq $16, %rsp
    call ut_bridge_map_create
    pushq %rax
    popq %rax
    movq %rax, ut_fn_make1.ut_fn_env(%rbp)
    pushq ut_fn_make1.ut_fn_env(%rbp)
    leaq text_0(%rip), %rdi
    movq $3, %rsi
    call ut_bridge_text_value
    pushq %rax
    pushq $1
    popq %rdx
    popq %rsi
    popq %rdi
    call ut_bridge_map_set
    pushq %rax
    addq $8, %rsp
    pushq ut_fn_make1.ut_fn_env(%rbp)
    popq %rax
    leave
    ret
.size ut_fn_make1, .-ut_fn_make1

.type ut_fn_eval0, @function
ut_fn_eval0:
    .set ut_fn_eval0.ut_fn_env, -8
    .set ut_fn_eval0.value, -16
    pushq %rbp
    movq %rsp, %rbp
    subq $16, %rsp
    movq %rdi, ut_fn_eval0.ut_fn_env(%rbp)
    movq %rsi, ut_fn_eval0.value(%rbp)
    pushq ut_fn_eval0.value(%rbp)
    pushq $3
    popq %rcx
    popq %rax
    addq %rcx, %rax
    pushq %rax
    popq %rax
    leave
    ret
.size ut_fn_eval0, .-ut_fn_eval0

.type double, @function
double:
    .set double.value, -8
    pushq %rbp
    movq %rsp, %rbp
    subq $16, %rsp
    movq %rdi, double.value(%rbp)
    pushq double.value(%rbp)
    pushq $2
    popq %rcx
    popq %rax
    imulq %rcx, %rax
    pushq %rax
    popq %rax
    leave
    ret
.size double, .-double

.type apply_twice, @function
apply_twice:
    .set apply_twice.callback, -8
    .set apply_twice.value, -16
    pushq %rbp
    movq %rsp, %rbp
    subq $16, %rsp
    movq %rdi, apply_twice.callback(%rbp)
    movq %rsi, apply_twice.value(%rbp)
    pushq apply_twice.callback(%rbp)
    pushq apply_twice.callback(%rbp)
    pushq apply_twice.value(%rbp)
    popq %rsi
    popq %rdi
    call ut_fn_apply
    pushq %rax
    popq %rsi
    popq %rdi
    call ut_fn_apply
    pushq %rax
    popq %rax
    leave
    ret
.size apply_twice, .-apply_twice

.type main, @function
main:
    .set main.operation, -8
    pushq %rbp
    movq %rsp, %rbp
    subq $16, %rsp
    call ut_fn_make1
    pushq %rax
    popq %rax
    movq %rax, main.operation(%rbp)
    pushq main.operation(%rbp)
    pushq $7
    popq %rsi
    popq %rdi
    call apply_twice
    pushq %rax
    popq %rdi
    call print_integer
    call print_newline
    call ut_fn_make0
    pushq %rax
    pushq $7
    popq %rsi
    popq %rdi
    call apply_twice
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
