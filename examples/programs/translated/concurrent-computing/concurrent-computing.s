    .globl main
    .section .rodata
integer_format: .asciz "%lld"
text_format: .asciz "%s"
newline_format: .asciz "\n"

    .text
.type ut_worker_dispatch, @function
ut_worker_dispatch:
    .set ut_worker_dispatch.ut_worker_tag, -8
    pushq %rbp
    movq %rsp, %rbp
    subq $16, %rsp
    movq %rdi, ut_worker_dispatch.ut_worker_tag(%rbp)
    pushq ut_worker_dispatch.ut_worker_tag(%rbp)
    pushq $0
    popq %rcx
    popq %rax
    cmpq %rcx, %rax
    jne .Lut_worker_dispatch_L1
    call count
    pushq %rax
    popq %rax
    leave
    ret
    jmp .Lut_worker_dispatch_L2
.Lut_worker_dispatch_L1:
.Lut_worker_dispatch_L2:
    pushq ut_worker_dispatch.ut_worker_tag(%rbp)
    pushq $1
    popq %rcx
    popq %rax
    cmpq %rcx, %rax
    jne .Lut_worker_dispatch_L3
    call double
    pushq %rax
    popq %rax
    leave
    ret
    jmp .Lut_worker_dispatch_L4
.Lut_worker_dispatch_L3:
.Lut_worker_dispatch_L4:
    pushq $0
    popq %rax
    leave
    ret
.size ut_worker_dispatch, .-ut_worker_dispatch

.type count, @function
count:
    pushq %rbp
    movq %rsp, %rbp
    pushq $6
    pushq $7
    popq %rcx
    popq %rax
    imulq %rcx, %rax
    pushq %rax
    popq %rax
    leave
    ret
.size count, .-count

.type double, @function
double:
    pushq %rbp
    movq %rsp, %rbp
    pushq $2
    pushq $11
    popq %rcx
    popq %rax
    imulq %rcx, %rax
    pushq %rax
    popq %rax
    leave
    ret
.size double, .-double

.type start_count, @function
start_count:
    pushq %rbp
    movq %rsp, %rbp
    pushq $0
    popq %rdi
    leaq ut_worker_dispatch(%rip), %rsi
    call ut_bridge_thread_start
    pushq %rax
    popq %rax
    leave
    ret
.size start_count, .-start_count

.type collect, @function
collect:
    .set collect.worker, -8
    pushq %rbp
    movq %rsp, %rbp
    subq $16, %rsp
    movq %rdi, collect.worker(%rbp)
    pushq collect.worker(%rbp)
    popq %rdi
    call ut_bridge_thread_join
    pushq %rax
    popq %rax
    leave
    ret
.size collect, .-collect

.type main, @function
main:
    .set main.first, -8
    .set main.second, -16
    pushq %rbp
    movq %rsp, %rbp
    subq $16, %rsp
    call start_count
    pushq %rax
    popq %rax
    movq %rax, main.first(%rbp)
    pushq $1
    popq %rdi
    leaq ut_worker_dispatch(%rip), %rsi
    call ut_bridge_thread_start
    pushq %rax
    popq %rax
    movq %rax, main.second(%rbp)
    pushq main.first(%rbp)
    popq %rdi
    call collect
    pushq %rax
    popq %rdi
    call print_integer
    call print_newline
    pushq main.second(%rbp)
    popq %rdi
    call ut_bridge_thread_join
    pushq %rax
    popq %rdi
    call print_integer
    call print_newline
    xorl %eax, %eax
    leave
    ret
.size main, .-main

ut_bridge_thread_join:
    pushq %rbp
    movq %rsp, %rbp
    andq $-16, %rsp
    call ut_host_thread_join@PLT
    leave
    ret

ut_bridge_thread_start:
    pushq %rbp
    movq %rsp, %rbp
    andq $-16, %rsp
    call ut_host_thread_start@PLT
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
