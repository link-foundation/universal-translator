default rel
extern printf
extern ut_host_print_text_value
extern ut_host_tcp_accept
extern ut_host_tcp_close
extern ut_host_tcp_connect
extern ut_host_tcp_listen
extern ut_host_tcp_local_port
extern ut_host_tcp_receive
extern ut_host_tcp_send
extern ut_host_text_value
global main

section .data
integer_format: db "%lld", 0
text_format: db "%s", 0
newline_format: db 10, 0
text_0: db "127.0.0.1", 0
text_1: db "h", 195, 169, 0
text_2: db "okay", 0

section .text
open_listener:
    %push open_listener
    push rbp
    mov rbp, rsp
    lea rdi, [text_0]
    mov rsi, 9
    call ut_bridge_text_value
    push rax
    push 0
    pop rsi
    pop rdi
    call ut_bridge_tcp_listen
    push rax
    pop rax
    leave
    ret
    %pop

receive_message:
    %push receive_message
    %define %$stream qword [rbp - 8]
    %define %$byte_count qword [rbp - 16]
    push rbp
    mov rbp, rsp
    sub rsp, 16
    mov %$stream, rdi
    mov %$byte_count, rsi
; @types text _ _
    push %$stream
    push %$byte_count
    pop rsi
    pop rdi
    call ut_bridge_tcp_receive
    push rax
    pop rax
    leave
    ret
    %pop

receive_request:
    %push receive_request
    %define %$stream qword [rbp - 8]
    push rbp
    mov rbp, rsp
    sub rsp, 16
    mov %$stream, rdi
; @types text _
    push %$stream
    push 3
    pop rsi
    pop rdi
    call receive_message
    push rax
    pop rax
    leave
    ret
    %pop

disconnect:
    %push disconnect
    %define %$stream qword [rbp - 8]
    push rbp
    mov rbp, rsp
    sub rsp, 16
    mov %$stream, rdi
    push %$stream
    pop rdi
    call ut_bridge_tcp_close
    push rax
    add rsp, 8
    leave
    ret
    %pop

main:
    %push main
    %define %$listener qword [rbp - 8]
    %define %$port qword [rbp - 16]
    %define %$client qword [rbp - 24]
    %define %$server qword [rbp - 32]
    push rbp
    mov rbp, rsp
    sub rsp, 32
    call open_listener
    push rax
    pop rax
    mov %$listener, rax
    push %$listener
    pop rdi
    call ut_bridge_tcp_local_port
    push rax
    pop rax
    mov %$port, rax
    lea rdi, [text_0]
    mov rsi, 9
    call ut_bridge_text_value
    push rax
    push %$port
    pop rsi
    pop rdi
    call ut_bridge_tcp_connect
    push rax
    pop rax
    mov %$client, rax
    push %$listener
    pop rdi
    call ut_bridge_tcp_accept
    push rax
    pop rax
    mov %$server, rax
    push %$client
    lea rdi, [text_1]
    mov rsi, 3
    call ut_bridge_text_value
    push rax
    pop rsi
    pop rdi
    call ut_bridge_tcp_send
    push rax
    add rsp, 8
    push %$server
    pop rdi
    call receive_request
    push rax
    pop rdi
    call ut_bridge_print_text_value
    call print_newline
    push %$server
    lea rdi, [text_2]
    mov rsi, 4
    call ut_bridge_text_value
    push rax
    pop rsi
    pop rdi
    call ut_bridge_tcp_send
    push rax
    add rsp, 8
    push %$client
    push 4
    pop rsi
    pop rdi
    call ut_bridge_tcp_receive
    push rax
    pop rdi
    call ut_bridge_print_text_value
    call print_newline
    push %$server
    pop rdi
    call disconnect
    push %$client
    pop rdi
    call ut_bridge_tcp_close
    push rax
    add rsp, 8
    push %$listener
    pop rdi
    call ut_bridge_tcp_close
    push rax
    add rsp, 8
    xor eax, eax
    leave
    ret
    %pop

ut_bridge_print_text_value:
    push rbp
    mov rbp, rsp
    and rsp, -16
    call ut_host_print_text_value wrt ..plt
    leave
    ret

ut_bridge_tcp_accept:
    push rbp
    mov rbp, rsp
    and rsp, -16
    call ut_host_tcp_accept wrt ..plt
    leave
    ret

ut_bridge_tcp_close:
    push rbp
    mov rbp, rsp
    and rsp, -16
    call ut_host_tcp_close wrt ..plt
    leave
    ret

ut_bridge_tcp_connect:
    push rbp
    mov rbp, rsp
    and rsp, -16
    call ut_host_tcp_connect wrt ..plt
    leave
    ret

ut_bridge_tcp_listen:
    push rbp
    mov rbp, rsp
    and rsp, -16
    call ut_host_tcp_listen wrt ..plt
    leave
    ret

ut_bridge_tcp_local_port:
    push rbp
    mov rbp, rsp
    and rsp, -16
    call ut_host_tcp_local_port wrt ..plt
    leave
    ret

ut_bridge_tcp_receive:
    push rbp
    mov rbp, rsp
    and rsp, -16
    call ut_host_tcp_receive wrt ..plt
    leave
    ret

ut_bridge_tcp_send:
    push rbp
    mov rbp, rsp
    and rsp, -16
    call ut_host_tcp_send wrt ..plt
    leave
    ret

ut_bridge_text_value:
    push rbp
    mov rbp, rsp
    and rsp, -16
    call ut_host_text_value wrt ..plt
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
