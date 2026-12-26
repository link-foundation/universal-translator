    .globl main
    .section .rodata
integer_format: .asciz "%lld"
text_format: .asciz "%s"
newline_format: .asciz "\n"
text_0: .asciz "127.0.0.1"
text_1: .asciz "h\303\251"
text_2: .asciz "okay"

    .text
.type open_listener, @function
open_listener:
    pushq %rbp
    movq %rsp, %rbp
    leaq text_0(%rip), %rdi
    movq $9, %rsi
    call ut_bridge_text_value
    pushq %rax
    pushq $0
    popq %rsi
    popq %rdi
    call ut_bridge_tcp_listen
    pushq %rax
    popq %rax
    leave
    ret
.size open_listener, .-open_listener

.type receive_message, @function
receive_message:
    .set receive_message.stream, -8
    .set receive_message.byte_count, -16
    pushq %rbp
    movq %rsp, %rbp
    subq $16, %rsp
    movq %rdi, receive_message.stream(%rbp)
    movq %rsi, receive_message.byte_count(%rbp)
# @types text _ _
    pushq receive_message.stream(%rbp)
    pushq receive_message.byte_count(%rbp)
    popq %rsi
    popq %rdi
    call ut_bridge_tcp_receive
    pushq %rax
    popq %rax
    leave
    ret
.size receive_message, .-receive_message

.type receive_request, @function
receive_request:
    .set receive_request.stream, -8
    pushq %rbp
    movq %rsp, %rbp
    subq $16, %rsp
    movq %rdi, receive_request.stream(%rbp)
# @types text _
    pushq receive_request.stream(%rbp)
    pushq $3
    popq %rsi
    popq %rdi
    call receive_message
    pushq %rax
    popq %rax
    leave
    ret
.size receive_request, .-receive_request

.type disconnect, @function
disconnect:
    .set disconnect.stream, -8
    pushq %rbp
    movq %rsp, %rbp
    subq $16, %rsp
    movq %rdi, disconnect.stream(%rbp)
    pushq disconnect.stream(%rbp)
    popq %rdi
    call ut_bridge_tcp_close
    pushq %rax
    addq $8, %rsp
    leave
    ret
.size disconnect, .-disconnect

.type main, @function
main:
    .set main.listener, -8
    .set main.port, -16
    .set main.client, -24
    .set main.server, -32
    pushq %rbp
    movq %rsp, %rbp
    subq $32, %rsp
    call open_listener
    pushq %rax
    popq %rax
    movq %rax, main.listener(%rbp)
    pushq main.listener(%rbp)
    popq %rdi
    call ut_bridge_tcp_local_port
    pushq %rax
    popq %rax
    movq %rax, main.port(%rbp)
    leaq text_0(%rip), %rdi
    movq $9, %rsi
    call ut_bridge_text_value
    pushq %rax
    pushq main.port(%rbp)
    popq %rsi
    popq %rdi
    call ut_bridge_tcp_connect
    pushq %rax
    popq %rax
    movq %rax, main.client(%rbp)
    pushq main.listener(%rbp)
    popq %rdi
    call ut_bridge_tcp_accept
    pushq %rax
    popq %rax
    movq %rax, main.server(%rbp)
    pushq main.client(%rbp)
    leaq text_1(%rip), %rdi
    movq $3, %rsi
    call ut_bridge_text_value
    pushq %rax
    popq %rsi
    popq %rdi
    call ut_bridge_tcp_send
    pushq %rax
    addq $8, %rsp
    pushq main.server(%rbp)
    popq %rdi
    call receive_request
    pushq %rax
    popq %rdi
    call ut_bridge_print_text_value
    call print_newline
    pushq main.server(%rbp)
    leaq text_2(%rip), %rdi
    movq $4, %rsi
    call ut_bridge_text_value
    pushq %rax
    popq %rsi
    popq %rdi
    call ut_bridge_tcp_send
    pushq %rax
    addq $8, %rsp
    pushq main.client(%rbp)
    pushq $4
    popq %rsi
    popq %rdi
    call ut_bridge_tcp_receive
    pushq %rax
    popq %rdi
    call ut_bridge_print_text_value
    call print_newline
    pushq main.server(%rbp)
    popq %rdi
    call disconnect
    pushq main.client(%rbp)
    popq %rdi
    call ut_bridge_tcp_close
    pushq %rax
    addq $8, %rsp
    pushq main.listener(%rbp)
    popq %rdi
    call ut_bridge_tcp_close
    pushq %rax
    addq $8, %rsp
    xorl %eax, %eax
    leave
    ret
.size main, .-main

ut_bridge_print_text_value:
    pushq %rbp
    movq %rsp, %rbp
    andq $-16, %rsp
    call ut_host_print_text_value@PLT
    leave
    ret

ut_bridge_tcp_accept:
    pushq %rbp
    movq %rsp, %rbp
    andq $-16, %rsp
    call ut_host_tcp_accept@PLT
    leave
    ret

ut_bridge_tcp_close:
    pushq %rbp
    movq %rsp, %rbp
    andq $-16, %rsp
    call ut_host_tcp_close@PLT
    leave
    ret

ut_bridge_tcp_connect:
    pushq %rbp
    movq %rsp, %rbp
    andq $-16, %rsp
    call ut_host_tcp_connect@PLT
    leave
    ret

ut_bridge_tcp_listen:
    pushq %rbp
    movq %rsp, %rbp
    andq $-16, %rsp
    call ut_host_tcp_listen@PLT
    leave
    ret

ut_bridge_tcp_local_port:
    pushq %rbp
    movq %rsp, %rbp
    andq $-16, %rsp
    call ut_host_tcp_local_port@PLT
    leave
    ret

ut_bridge_tcp_receive:
    pushq %rbp
    movq %rsp, %rbp
    andq $-16, %rsp
    call ut_host_tcp_receive@PLT
    leave
    ret

ut_bridge_tcp_send:
    pushq %rbp
    movq %rsp, %rbp
    andq $-16, %rsp
    call ut_host_tcp_send@PLT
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
