default rel
extern printf
extern ut_host_queue_create
extern ut_host_queue_dequeue
extern ut_host_queue_enqueue
extern ut_host_queue_peek
extern ut_host_queue_size
global main

section .data
integer_format: db "%lld", 0
text_format: db "%s", 0
newline_format: db 10, 0

section .text
main:
    %push main
    %define %$queue qword [rbp - 8]
    push rbp
    mov rbp, rsp
    sub rsp, 16
    call ut_bridge_queue_create
    push rax
    pop rax
    mov %$queue, rax
    push %$queue
    push 1
    pop rsi
    pop rdi
    call ut_bridge_queue_enqueue
    push rax
    add rsp, 8
    push %$queue
    push 2
    pop rsi
    pop rdi
    call ut_bridge_queue_enqueue
    push rax
    add rsp, 8
    push %$queue
    pop rdi
    call ut_bridge_queue_peek
    push rax
    pop rdi
    call print_integer
    call print_newline
    push %$queue
    pop rdi
    call ut_bridge_queue_dequeue
    push rax
    pop rdi
    call print_integer
    call print_newline
    push %$queue
    pop rdi
    call ut_bridge_queue_dequeue
    push rax
    pop rdi
    call print_integer
    call print_newline
    push %$queue
    pop rdi
    call ut_bridge_queue_size
    push rax
    pop rdi
    call print_integer
    call print_newline
    xor eax, eax
    leave
    ret
    %pop

ut_bridge_queue_create:
    push rbp
    mov rbp, rsp
    and rsp, -16
    call ut_host_queue_create wrt ..plt
    leave
    ret

ut_bridge_queue_dequeue:
    push rbp
    mov rbp, rsp
    and rsp, -16
    call ut_host_queue_dequeue wrt ..plt
    leave
    ret

ut_bridge_queue_enqueue:
    push rbp
    mov rbp, rsp
    and rsp, -16
    call ut_host_queue_enqueue wrt ..plt
    leave
    ret

ut_bridge_queue_peek:
    push rbp
    mov rbp, rsp
    and rsp, -16
    call ut_host_queue_peek wrt ..plt
    leave
    ret

ut_bridge_queue_size:
    push rbp
    mov rbp, rsp
    and rsp, -16
    call ut_host_queue_size wrt ..plt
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
