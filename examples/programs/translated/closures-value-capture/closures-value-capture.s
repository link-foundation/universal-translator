    .globl main
    .section .rodata
integer_format: .asciz "%lld"
text_format: .asciz "%s"
newline_format: .asciz "\n"
text_0: .asciz "tag"
text_1: .asciz "0"
text_2: .asciz "1"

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
    .set ut_fn_make0.ut_fn_slot0, -8
    .set ut_fn_make0.ut_fn_slot1, -16
    .set ut_fn_make0.ut_fn_env, -24
    pushq %rbp
    movq %rsp, %rbp
    subq $32, %rsp
    movq %rdi, ut_fn_make0.ut_fn_slot0(%rbp)
    movq %rsi, ut_fn_make0.ut_fn_slot1(%rbp)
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
    leaq text_1(%rip), %rdi
    movq $1, %rsi
    call ut_bridge_text_value
    pushq %rax
    pushq ut_fn_make0.ut_fn_slot0(%rbp)
    popq %rdx
    popq %rsi
    popq %rdi
    call ut_bridge_map_set
    pushq %rax
    addq $8, %rsp
    pushq ut_fn_make0.ut_fn_env(%rbp)
    leaq text_2(%rip), %rdi
    movq $1, %rsi
    call ut_bridge_text_value
    pushq %rax
    pushq ut_fn_make0.ut_fn_slot1(%rbp)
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
    pushq ut_fn_eval0.ut_fn_env(%rbp)
    leaq text_1(%rip), %rdi
    movq $1, %rsi
    call ut_bridge_text_value
    pushq %rax
    popq %rsi
    popq %rdi
    call ut_bridge_map_get
    pushq %rax
    pushq ut_fn_eval0.ut_fn_env(%rbp)
    leaq text_2(%rip), %rdi
    movq $1, %rsi
    call ut_bridge_text_value
    pushq %rax
    popq %rsi
    popq %rdi
    call ut_bridge_map_get
    pushq %rax
    popq %rcx
    popq %rax
    imulq %rcx, %rax
    pushq %rax
    popq %rcx
    popq %rax
    addq %rcx, %rax
    pushq %rax
    popq %rax
    leave
    ret
.size ut_fn_eval0, .-ut_fn_eval0

.type make_adder, @function
make_adder:
    .set make_adder.offset, -8
    .set make_adder.scale, -16
    .set make_adder.add, -24
    pushq %rbp
    movq %rsp, %rbp
    subq $32, %rsp
    movq %rdi, make_adder.offset(%rbp)
    pushq $2
    popq %rax
    movq %rax, make_adder.scale(%rbp)
    pushq make_adder.offset(%rbp)
    pushq make_adder.scale(%rbp)
    popq %rsi
    popq %rdi
    call ut_fn_make0
    pushq %rax
    popq %rax
    movq %rax, make_adder.add(%rbp)
    pushq make_adder.add(%rbp)
    popq %rax
    leave
    ret
.size make_adder, .-make_adder

.type main, @function
main:
    .set main.add_six, -8
    .set main.add_ten, -16
    pushq %rbp
    movq %rsp, %rbp
    subq $16, %rsp
    pushq $3
    popq %rdi
    call make_adder
    pushq %rax
    popq %rax
    movq %rax, main.add_six(%rbp)
    pushq $5
    popq %rdi
    call make_adder
    pushq %rax
    popq %rax
    movq %rax, main.add_ten(%rbp)
    pushq main.add_six(%rbp)
    pushq $10
    popq %rsi
    popq %rdi
    call ut_fn_apply
    pushq %rax
    popq %rdi
    call print_integer
    call print_newline
    pushq main.add_ten(%rbp)
    pushq $10
    popq %rsi
    popq %rdi
    call ut_fn_apply
    pushq %rax
    popq %rdi
    call print_integer
    call print_newline
    pushq main.add_six(%rbp)
    pushq $20
    popq %rsi
    popq %rdi
    call ut_fn_apply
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
