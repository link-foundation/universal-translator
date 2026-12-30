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
    imulq %rcx, %rax
    pushq %rax
    popq %rax
    leave
    ret
.size ut_fn_eval0, .-ut_fn_eval0

.type apply_to_each, @function
apply_to_each:
    .set apply_to_each.callback, -8
    .set apply_to_each.values, -16
    .set apply_to_each.index, -24
    .set apply_to_each.value, -32
    pushq %rbp
    movq %rsp, %rbp
    subq $32, %rsp
    movq %rdi, apply_to_each.callback(%rbp)
    pushq $3
    pushq $0
    popq %rsi
    popq %rdi
    call new_array
    pushq %rax
    pushq (%rsp)
    pushq $0
    pushq $1
    popq %rdx
    popq %rcx
    popq %rax
    movq %rdx, (%rax,%rcx,8)
    pushq (%rsp)
    pushq $1
    pushq $2
    popq %rdx
    popq %rcx
    popq %rax
    movq %rdx, (%rax,%rcx,8)
    pushq (%rsp)
    pushq $2
    pushq $3
    popq %rdx
    popq %rcx
    popq %rax
    movq %rdx, (%rax,%rcx,8)
    popq %rax
    movq %rax, apply_to_each.values(%rbp)
    pushq $0
    popq %rax
    movq %rax, apply_to_each.index(%rbp)
.Lapply_to_each_L1:
    pushq apply_to_each.index(%rbp)
    pushq apply_to_each.values(%rbp)
    popq %rax
    pushq -8(%rax)
    popq %rcx
    popq %rax
    cmpq %rcx, %rax
    jge .Lapply_to_each_L2
    pushq apply_to_each.values(%rbp)
    pushq apply_to_each.index(%rbp)
    popq %rcx
    popq %rax
    pushq (%rax,%rcx,8)
    popq %rax
    movq %rax, apply_to_each.value(%rbp)
    pushq apply_to_each.callback(%rbp)
    pushq apply_to_each.value(%rbp)
    popq %rsi
    popq %rdi
    call ut_fn_apply
    pushq %rax
    popq %rdi
    call print_integer
    call print_newline
    pushq apply_to_each.index(%rbp)
    pushq $1
    popq %rcx
    popq %rax
    addq %rcx, %rax
    pushq %rax
    popq %rax
    movq %rax, apply_to_each.index(%rbp)
    jmp .Lapply_to_each_L1
.Lapply_to_each_L2:
    leave
    ret
.size apply_to_each, .-apply_to_each

.type main, @function
main:
    pushq %rbp
    movq %rsp, %rbp
    call ut_fn_make0
    pushq %rax
    popq %rdi
    call apply_to_each
    xorl %eax, %eax
    leave
    ret
.size main, .-main

new_array:
    pushq %rbp
    movq %rsp, %rbp
    andq $-16, %rsp
    pushq %rdi
    pushq %rsi
    leaq 8(,%rdi,8), %rdi
    call malloc@PLT
    popq %rsi
    popq %rdi
    movq %rdi, (%rax)
    addq $8, %rax
    xorl %ecx, %ecx
.Lnew_array_fill:
    cmpq %rdi, %rcx
    jge .Lnew_array_done
    movq %rsi, (%rax,%rcx,8)
    incq %rcx
    jmp .Lnew_array_fill
.Lnew_array_done:
    leave
    ret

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
