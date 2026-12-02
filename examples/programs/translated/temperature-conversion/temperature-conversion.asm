default rel
extern printf
global main

section .data
integer_format: db "%lld", 0
text_format: db "%s", 0
newline_format: db 10, 0

section .text
; Convert temperatures between Celsius and Fahrenheit
to_fahrenheit:
    %push to_fahrenheit
    %define %$celsius qword [rbp - 8]
    push rbp
    mov rbp, rsp
    sub rsp, 16
    mov %$celsius, rdi
; @types real real
    push %$celsius
    mov rax, 0x4022000000000000
    push rax
    pop rcx
    pop rax
    movq xmm0, rax
    movq xmm1, rcx
    mulsd xmm0, xmm1
    movq rax, xmm0
    push rax
    mov rax, 0x4014000000000000
    push rax
    pop rcx
    pop rax
    movq xmm0, rax
    movq xmm1, rcx
    divsd xmm0, xmm1
    movq rax, xmm0
    push rax
    mov rax, 0x4040000000000000
    push rax
    pop rcx
    pop rax
    movq xmm0, rax
    movq xmm1, rcx
    addsd xmm0, xmm1
    movq rax, xmm0
    push rax
    pop rax
    leave
    ret
    %pop

to_celsius:
    %push to_celsius
    %define %$fahrenheit qword [rbp - 8]
    push rbp
    mov rbp, rsp
    sub rsp, 16
    mov %$fahrenheit, rdi
; @types real real
    push %$fahrenheit
    mov rax, 0x4040000000000000
    push rax
    pop rcx
    pop rax
    movq xmm0, rax
    movq xmm1, rcx
    subsd xmm0, xmm1
    movq rax, xmm0
    push rax
    mov rax, 0x4014000000000000
    push rax
    pop rcx
    pop rax
    movq xmm0, rax
    movq xmm1, rcx
    mulsd xmm0, xmm1
    movq rax, xmm0
    push rax
    mov rax, 0x4022000000000000
    push rax
    pop rcx
    pop rax
    movq xmm0, rax
    movq xmm1, rcx
    divsd xmm0, xmm1
    movq rax, xmm0
    push rax
    pop rax
    leave
    ret
    %pop

main:
    %push main
    push rbp
    mov rbp, rsp
    mov rax, 0x4042C00000000000
    push rax
    pop rdi
    call to_fahrenheit
    push rax
    pop rax
    movq xmm0, rax
    call ut_print_real
    call print_newline
    mov rax, 0xC031800000000000
    push rax
    pop rdi
    call to_fahrenheit
    push rax
    pop rax
    movq xmm0, rax
    call ut_print_real
    call print_newline
    mov rax, 0x4058E00000000000
    push rax
    pop rdi
    call to_celsius
    push rax
    pop rax
    movq xmm0, rax
    call ut_print_real
    call print_newline
    mov rax, 0x3FE0000000000000
    push rax
    pop rdi
    call to_celsius
    push rax
    pop rax
    movq xmm0, rax
    call ut_print_real
    call print_newline
    xor eax, eax
    leave
    ret
    %pop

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


extern stdout
extern fputs
extern snprintf
extern strtod
extern memcpy
extern memset
section .text
section .rodata
    align 16
ut_real_CPI0_0:
    dq 0x7fffffffffffffff
    dq 0x7fffffffffffffff
ut_real_CPI0_2:
    dq 0x8000000000000000
    dq 0x8000000000000000
section .rodata
    align 8
ut_real_CPI0_1:
    dq 0x7ff0000000000000
section .text
ut_print_real:
	push	rbp
	push	r15
	push	r14
	push	r13
	push	r12
	push	rbx
	sub	rsp, 152
	ucomisd	xmm0, xmm0
	jp	ut_real_BB0_1
	movapd	xmm1, oword [ut_real_CPI0_0]
	andpd	xmm1, xmm0
	ucomisd	xmm1, qword [ut_real_CPI0_1]
	jb	ut_real_BB0_6
	xorpd	xmm1, xmm1
	ucomisd	xmm1, xmm0
	lea	rax, [ut_real_.str.1]
	lea	rdi, [ut_real_.str.2]
	cmova	rdi, rax
	jmp	ut_real_BB0_4
ut_real_BB0_6:
	xorpd	xmm1, xmm1
	ucomisd	xmm0, xmm1
	jne	ut_real_BB0_8
	jp	ut_real_BB0_8
	movq	rax, xmm0
	test	rax, rax
	lea	rax, [ut_real_.str.3]
	lea	rdi, [ut_real_.str.4]
	cmovs	rdi, rax
ut_real_BB0_4:
	mov	rax, qword [stdout wrt ..got]
	mov	rsi, qword [rax]
ut_real_BB0_5:
	add	rsp, 152
	pop	rbx
	pop	r12
	pop	r13
	pop	r14
	pop	r15
	pop	rbp
	jmp	fputs wrt ..plt
ut_real_BB0_8:
	movapd	xmm1, oword [ut_real_CPI0_2]
	xorpd	xmm1, xmm0
	movapd	oword [rsp + 64], xmm0
	maxsd	xmm1, xmm0
	mov	ebp, 1
	lea	rbx, [rsp + 80]
	mov	dword [rsp + 12], 0
	movapd	oword [rsp + 16], xmm1
ut_real_BB0_10:
	lea	ecx, [rbp - 1]
	mov	esi, 64
	mov	rdi, rbx
	lea	rdx, [ut_real_.str.5]
	movapd	xmm0, xmm1
	mov	al, 1
	call	snprintf wrt ..plt
	lea	rcx, [rsp + 83]
	lea	rax, [rsp + 82]
	xor	r13d, r13d
ut_real_BB0_11:
	movzx	edx, byte [rax - 2]
	cmp	edx, 46
	je	ut_real_BB0_14
	cmp	edx, 101
	je	ut_real_BB0_15
	movsx	rdx, dl
	lea	rsi, [4*r13]
	add	rsi, r13
	lea	r13, [rdx + 2*rsi]
	add	r13, -48
ut_real_BB0_14:
	inc	rax
	inc	rcx
	jmp	ut_real_BB0_11
ut_real_BB0_15:
	mov	sil, byte [rax]
	xor	edx, edx
ut_real_BB0_16:
	test	sil, sil
	je	ut_real_BB0_17
	lea	edx, [rdx + 4*rdx]
	movsx	esi, sil
	lea	edx, [rsi + 2*rdx]
	add	edx, -48
	mov	sil, byte [rcx]
	inc	rcx
	jmp	ut_real_BB0_16
ut_real_BB0_17:
	mov	r12d, edx
	neg	r12d
	cmp	byte [rax - 1], 45
	cmovne	r12d, edx
	sub	r12d, ebp
	lea	r15d, [r12 + 1]
	mov	rdi, rbx
	xor	esi, esi
	call	strtod wrt ..plt
	movapd	xmm1, oword [rsp + 16]
	ucomisd	xmm0, xmm1
	jne	ut_real_BB0_20
	jnp	ut_real_BB0_18
ut_real_BB0_20:
	xor	eax, eax
	ucomisd	xmm1, xmm0
	seta	al
	lea	r14, [2*rax - 1]
	add	r14, r13
	ucomisd	xmm0, xmm1
	jbe	ut_real_BB0_21
	mov	eax, 1
	cmp	ebp, 2
	jb	ut_real_BB0_25
	mov	ecx, dword [rsp + 12]
ut_real_BB0_24:
	add	rax, rax
	lea	rax, [rax + 4*rax]
	dec	ecx
	jne	ut_real_BB0_24
ut_real_BB0_25:
	cmp	r13, rax
	lea	rax, [r13 + 4*r13]
	lea	rax, [rax + rax - 1]
	cmove	r14, rax
	cmovne	r12d, r15d
	jmp	ut_real_BB0_26
ut_real_BB0_21:
	mov	r12d, r15d
ut_real_BB0_26:
	mov	esi, 64
	mov	rdi, rbx
	lea	rdx, [ut_real_.str.6]
	mov	rcx, r14
	mov	r8d, r12d
	xor	eax, eax
	call	snprintf wrt ..plt
	mov	rdi, rbx
	xor	esi, esi
	call	strtod wrt ..plt
	movapd	xmm1, oword [rsp + 16]
	ucomisd	xmm0, xmm1
	jne	ut_real_BB0_9
	jnp	ut_real_BB0_27
ut_real_BB0_9:
	inc	ebp
	inc	dword [rsp + 12]
	mov	r12d, r15d
	mov	r14, r13
	cmp	ebp, 18
	jne	ut_real_BB0_10
	jmp	ut_real_BB0_27
ut_real_BB0_18:
	mov	r12d, r15d
	mov	r14, r13
ut_real_BB0_27:
	mov	rcx, -3689348814741910323
	mov	rax, r14
	imul	rax, rcx
	ror	rax, 1
	mov	rdx, 1844674407370955161
	cmp	rax, rdx
	ja	ut_real_BB0_30
	mov	rsi, 1844674407370955162
ut_real_BB0_29:
	mov	rax, r14
	mul	rcx
	mov	r14, rdx
	shr	r14, 3
	inc	r12d
	mov	rax, r14
	imul	rax, rcx
	ror	rax, 1
	cmp	rax, rsi
	jb	ut_real_BB0_29
ut_real_BB0_30:
	lea	rdx, [ut_real_.str.7]
	lea	rdi, [rsp + 32]
	mov	esi, 24
	mov	rcx, r14
	xor	eax, eax
	call	snprintf wrt ..plt
	mov	r14d, eax
	lea	r15d, [r14 + r12]
	xorpd	xmm0, xmm0
	ucomisd	xmm0, qword [rsp + 64]
	jbe	ut_real_BB0_32
	lea	rbx, [rsp + 81]
	mov	byte [rbx - 1], 45
ut_real_BB0_32:
	lea	eax, [r15 - 22]
	cmp	eax, -28
	ja	ut_real_BB0_37
	lea	ebp, [r14 + r12]
	dec	ebp
	mov	al, byte [rsp + 32]
	mov	byte [rbx], al
	cmp	r14d, 2
	jl	ut_real_BB0_34
	lea	rdi, [rbx + 2]
	mov	byte [rbx + 1], 46
	lea	rsi, [rsp + 33]
	lea	edx, [r14 - 1]
	call	memcpy wrt ..plt
	add	r14d, -2
	add	rbx, r14
	add	rbx, 3
	jmp	ut_real_BB0_36
ut_real_BB0_37:
	test	r15d, r15d
	jg	ut_real_BB0_41
	mov	word [rbx], 11824
	lea	rdi, [rbx + 2]
	test	r15d, r15d
	js	ut_real_BB0_40
	mov	rbx, rdi
	jmp	ut_real_BB0_41
ut_real_BB0_34:
	inc	rbx
ut_real_BB0_36:
	lea	rsi, [rsp + 80]
	sub	rsi, rbx
	add	rsi, 64
	lea	rdx, [ut_real_.str.8]
	mov	rdi, rbx
	mov	ecx, ebp
	xor	eax, eax
	call	snprintf wrt ..plt
	jmp	ut_real_BB0_50
ut_real_BB0_40:
	mov	r12d, r15d
	not	r12d
	lea	rdx, [r12 + 1]
	mov	esi, 48
	call	memset wrt ..plt
	add	rbx, r12
	add	rbx, 3
ut_real_BB0_41:
	cmp	r15d, r14d
	mov	edx, r14d
	cmovg	edx, r15d
	test	edx, edx
	jle	ut_real_BB0_49
	mov	eax, r15d
	movsxd	rcx, r14d
	mov	edx, edx
	xor	esi, esi
ut_real_BB0_43:
	test	rsi, rsi
	je	ut_real_BB0_46
	cmp	rax, rsi
	jne	ut_real_BB0_46
	mov	byte [rbx], 46
	inc	rbx
ut_real_BB0_46:
	mov	dil, 48
	cmp	rsi, rcx
	jge	ut_real_BB0_48
	mov	dil, byte [rsp + rsi + 32]
ut_real_BB0_48:
	mov	byte [rbx], dil
	inc	rbx
	inc	rsi
	cmp	rdx, rsi
	jne	ut_real_BB0_43
ut_real_BB0_49:
	mov	byte [rbx], 0
ut_real_BB0_50:
	mov	rax, qword [stdout wrt ..got]
	mov	rsi, qword [rax]
	lea	rdi, [rsp + 80]
	call	fputs wrt ..plt
	add	rsp, 152
	pop	rbx
	pop	r12
	pop	r13
	pop	r14
	pop	r15
	pop	rbp
	ret
ut_real_BB0_1:
	mov	rax, qword [stdout wrt ..got]
	mov	rsi, qword [rax]
	lea	rdi, [ut_real_.str]
	jmp	ut_real_BB0_5
section .rodata
    align 16
ut_real_CPI1_0:
    dq 0x7fffffffffffffff
    dq 0x7fffffffffffffff
ut_real_CPI1_4:
    dq 0x8000000000000000
    dq 0x8000000000000000
section .rodata
    align 8
ut_real_CPI1_1:
    dq 0x7ff8000000000000
ut_real_CPI1_2:
    dq 0x7ff0000000000000
ut_real_CPI1_3:
    dq 0x3fe0000000000000
section .text
ut_real_remainder:
	ucomisd	xmm1, xmm0
	movsd	xmm3, qword [ut_real_CPI1_1]
	jp	ut_real_BB1_5
	movapd	xmm4, oword [ut_real_CPI1_0]
	movapd	xmm2, xmm0
	andpd	xmm2, xmm4
	ucomisd	xmm2, qword [ut_real_CPI1_2]
	jae	ut_real_BB1_5
	xorpd	xmm5, xmm5
	ucomisd	xmm1, xmm5
	jne	ut_real_BB1_3
	jnp	ut_real_BB1_5
ut_real_BB1_3:
	andpd	xmm1, xmm4
	ucomisd	xmm1, xmm2
	jbe	ut_real_BB1_6
	movapd	xmm3, xmm0
ut_real_BB1_5:
	movapd	xmm0, xmm3
	ret
ut_real_BB1_6:
	movapd	xmm3, xmm1
	addsd	xmm3, xmm1
	ucomisd	xmm2, xmm3
	jae	ut_real_BB1_12
	movapd	xmm3, xmm1
	jmp	ut_real_BB1_8
ut_real_BB1_12:
	movapd	xmm3, xmm1
ut_real_BB1_13:
	addsd	xmm3, xmm3
	movapd	xmm4, xmm3
	addsd	xmm4, xmm3
	ucomisd	xmm2, xmm4
	jae	ut_real_BB1_13
ut_real_BB1_8:
	ucomisd	xmm3, xmm1
	jb	ut_real_BB1_11
	movsd	xmm4, qword [ut_real_CPI1_3]
ut_real_BB1_10:
	movapd	xmm5, xmm3
	cmpnlesd	xmm5, xmm2
	andnpd	xmm5, xmm3
	subsd	xmm2, xmm5
	mulsd	xmm3, xmm4
	ucomisd	xmm3, xmm1
	jae	ut_real_BB1_10
ut_real_BB1_11:
	andpd	xmm0, oword [ut_real_CPI1_4]
	andpd	xmm2, oword [ut_real_CPI1_0]
	orpd	xmm2, xmm0
	movapd	xmm0, xmm2
	ret
section .rodata
ut_real_.str:
    db "NaN", 0
ut_real_.str.1:
    db "-Infinity", 0
ut_real_.str.2:
    db "Infinity", 0
ut_real_.str.3:
    db "-0", 0
ut_real_.str.4:
    db "0", 0
ut_real_.str.5:
    db "%.*e", 0
ut_real_.str.6:
    db "%llue%d", 0
ut_real_.str.7:
    db "%llu", 0
ut_real_.str.8:
    db "e%+d", 0

section .note.GNU-stack noalloc noexec nowrite progbits
