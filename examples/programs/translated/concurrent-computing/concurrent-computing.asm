default rel
extern printf
extern ut_host_thread_join
extern ut_host_thread_start
global main

section .data
integer_format: db "%lld", 0
text_format: db "%s", 0
newline_format: db 10, 0

section .text
ut_worker_dispatch:
    %push ut_worker_dispatch
    %define %$ut_worker_tag qword [rbp - 8]
    push rbp
    mov rbp, rsp
    sub rsp, 16
    mov %$ut_worker_tag, rdi
    push %$ut_worker_tag
    push 0
    pop rcx
    pop rax
    cmp rax, rcx
    jne .L1
    call count
    push rax
    pop rax
    leave
    ret
    jmp .L2
.L1:
.L2:
    push %$ut_worker_tag
    push 1
    pop rcx
    pop rax
    cmp rax, rcx
    jne .L3
    call double
    push rax
    pop rax
    leave
    ret
    jmp .L4
.L3:
.L4:
    push 0
    pop rax
    leave
    ret
    %pop

count:
    %push count
    push rbp
    mov rbp, rsp
    push 6
    push 7
    pop rcx
    pop rax
    imul rax, rcx
    push rax
    pop rax
    leave
    ret
    %pop

double:
    %push double
    push rbp
    mov rbp, rsp
    push 2
    push 11
    pop rcx
    pop rax
    imul rax, rcx
    push rax
    pop rax
    leave
    ret
    %pop

start_count:
    %push start_count
    push rbp
    mov rbp, rsp
    push 0
    pop rdi
    lea rsi, [rel ut_worker_dispatch]
    call ut_bridge_thread_start
    push rax
    pop rax
    leave
    ret
    %pop

collect:
    %push collect
    %define %$worker qword [rbp - 8]
    push rbp
    mov rbp, rsp
    sub rsp, 16
    mov %$worker, rdi
    push %$worker
    pop rdi
    call ut_bridge_thread_join
    push rax
    pop rax
    leave
    ret
    %pop

main:
    %push main
    %define %$first qword [rbp - 8]
    %define %$second qword [rbp - 16]
    push rbp
    mov rbp, rsp
    sub rsp, 16
    call start_count
    push rax
    pop rax
    mov %$first, rax
    push 1
    pop rdi
    lea rsi, [rel ut_worker_dispatch]
    call ut_bridge_thread_start
    push rax
    pop rax
    mov %$second, rax
    push %$first
    pop rdi
    call collect
    push rax
    pop rdi
    call print_integer
    call print_newline
    push %$second
    pop rdi
    call ut_bridge_thread_join
    push rax
    pop rdi
    call print_integer
    call print_newline
    xor eax, eax
    leave
    ret
    %pop

ut_bridge_thread_join:
    push rbp
    mov rbp, rsp
    and rsp, -16
    call ut_host_thread_join wrt ..plt
    leave
    ret

ut_bridge_thread_start:
    push rbp
    mov rbp, rsp
    and rsp, -16
    call ut_host_thread_start wrt ..plt
    leave
    ret

print_integer:
    push rbp
    mov rbp, rsp
    and rsp, -16
    mov rsi, rdi
    lea rdi, [integer_format]
    xor eax, eax
    call printf wrt ..plt
    leave
    ret

print_text:
    push rbp
    mov rbp, rsp
    and rsp, -16
    mov rsi, rdi
    lea rdi, [text_format]
    xor eax, eax
    call printf wrt ..plt
    leave
    ret

print_newline:
    push rbp
    mov rbp, rsp
    and rsp, -16
    lea rdi, [newline_format]
    xor eax, eax
    call printf wrt ..plt
    leave
    ret

section .note.GNU-stack noalloc noexec nowrite progbits
