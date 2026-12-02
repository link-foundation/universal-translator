    .globl main
    .section .rodata
integer_format: .asciz "%lld"
text_format: .asciz "%s"
newline_format: .asciz "\n"

    .text
.type main, @function
main:
    .set main.measurements, -8
    pushq %rbp
    movq %rsp, %rbp
    subq $16, %rsp
# @types _ array<real>
# Real array values retain their fractional part when stored and read.
    pushq $2
    movabsq $0x0000000000000000, %rax
    pushq %rax
    popq %rsi
    popq %rdi
    call new_array
    pushq %rax
    pushq (%rsp)
    pushq $0
    movabsq $0x3FF0000000000000, %rax
    pushq %rax
    popq %rdx
    popq %rcx
    popq %rax
    movq %rdx, (%rax,%rcx,8)
    pushq (%rsp)
    pushq $1
    movabsq $0x4004000000000000, %rax
    pushq %rax
    popq %rdx
    popq %rcx
    popq %rax
    movq %rdx, (%rax,%rcx,8)
    popq %rax
    movq %rax, main.measurements(%rbp)
    pushq main.measurements(%rbp)
    pushq $0
    pushq main.measurements(%rbp)
    pushq $0
    popq %rcx
    popq %rax
    pushq (%rax,%rcx,8)
    movabsq $0x4006000000000000, %rax
    pushq %rax
    popq %rcx
    popq %rax
    movq %rax, %xmm0
    movq %rcx, %xmm1
    addsd %xmm1, %xmm0
    movq %xmm0, %rax
    pushq %rax
    popq %rdx
    popq %rcx
    popq %rax
    movq %rdx, (%rax,%rcx,8)
    pushq main.measurements(%rbp)
    pushq $1
    pushq main.measurements(%rbp)
    pushq $1
    popq %rcx
    popq %rax
    pushq (%rax,%rcx,8)
    movabsq $0x4045800000000000, %rax
    pushq %rax
    popq %rcx
    popq %rax
    movq %rax, %xmm0
    movq %rcx, %xmm1
    subsd %xmm1, %xmm0
    movq %xmm0, %rax
    pushq %rax
    popq %rdx
    popq %rcx
    popq %rax
    movq %rdx, (%rax,%rcx,8)
    pushq main.measurements(%rbp)
    popq %rax
    pushq -8(%rax)
    popq %rdi
    call print_integer
    call print_newline
    pushq main.measurements(%rbp)
    pushq $0
    popq %rcx
    popq %rax
    pushq (%rax,%rcx,8)
    popq %rax
    movq %rax, %xmm0
    call ut_print_real
    call print_newline
    pushq main.measurements(%rbp)
    pushq $1
    popq %rcx
    popq %rax
    pushq (%rax,%rcx,8)
    popq %rax
    movq %rax, %xmm0
    call ut_print_real
    call print_newline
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


	.text
	.section	.rodata.cst16,"aM",@progbits,16
	.p2align	4, 0x0
.Lut_real_CPI0_0:
	.quad	0x7fffffffffffffff
	.quad	0x7fffffffffffffff
.Lut_real_CPI0_2:
	.quad	0x8000000000000000
	.quad	0x8000000000000000
	.section	.rodata.cst8,"aM",@progbits,8
	.p2align	3, 0x0
.Lut_real_CPI0_1:
	.quad	0x7ff0000000000000
	.text
	.type	ut_print_real,@function
ut_print_real:
	pushq	%rbp
	pushq	%r15
	pushq	%r14
	pushq	%r13
	pushq	%r12
	pushq	%rbx
	subq	$152, %rsp
	ucomisd	%xmm0, %xmm0
	jp	.Lut_real_BB0_1
	movapd	.Lut_real_CPI0_0(%rip), %xmm1
	andpd	%xmm0, %xmm1
	ucomisd	.Lut_real_CPI0_1(%rip), %xmm1
	jb	.Lut_real_BB0_6
	xorpd	%xmm1, %xmm1
	ucomisd	%xmm0, %xmm1
	leaq	.Lut_real_.str.1(%rip), %rax
	leaq	.Lut_real_.str.2(%rip), %rdi
	cmovaq	%rax, %rdi
	jmp	.Lut_real_BB0_4
.Lut_real_BB0_6:
	xorpd	%xmm1, %xmm1
	ucomisd	%xmm1, %xmm0
	jne	.Lut_real_BB0_8
	jp	.Lut_real_BB0_8
	movq	%xmm0, %rax
	testq	%rax, %rax
	leaq	.Lut_real_.str.3(%rip), %rax
	leaq	.Lut_real_.str.4(%rip), %rdi
	cmovsq	%rax, %rdi
.Lut_real_BB0_4:
	movq	stdout@GOTPCREL(%rip), %rax
	movq	(%rax), %rsi
.Lut_real_BB0_5:
	addq	$152, %rsp
	popq	%rbx
	popq	%r12
	popq	%r13
	popq	%r14
	popq	%r15
	popq	%rbp
	jmp	fputs@PLT
.Lut_real_BB0_8:
	movapd	.Lut_real_CPI0_2(%rip), %xmm1
	xorpd	%xmm0, %xmm1
	movapd	%xmm0, 64(%rsp)
	maxsd	%xmm0, %xmm1
	movl	$1, %ebp
	leaq	80(%rsp), %rbx
	movl	$0, 12(%rsp)
	movapd	%xmm1, 16(%rsp)
.Lut_real_BB0_10:
	leal	-1(%rbp), %ecx
	movl	$64, %esi
	movq	%rbx, %rdi
	leaq	.Lut_real_.str.5(%rip), %rdx
	movapd	%xmm1, %xmm0
	movb	$1, %al
	callq	snprintf@PLT
	leaq	83(%rsp), %rcx
	leaq	82(%rsp), %rax
	xorl	%r13d, %r13d
.Lut_real_BB0_11:
	movzbl	-2(%rax), %edx
	cmpl	$46, %edx
	je	.Lut_real_BB0_14
	cmpl	$101, %edx
	je	.Lut_real_BB0_15
	movsbq	%dl, %rdx
	leaq	(,%r13,4), %rsi
	addq	%r13, %rsi
	leaq	(%rdx,%rsi,2), %r13
	addq	$-48, %r13
.Lut_real_BB0_14:
	incq	%rax
	incq	%rcx
	jmp	.Lut_real_BB0_11
.Lut_real_BB0_15:
	movb	(%rax), %sil
	xorl	%edx, %edx
.Lut_real_BB0_16:
	testb	%sil, %sil
	je	.Lut_real_BB0_17
	leal	(%rdx,%rdx,4), %edx
	movsbl	%sil, %esi
	leal	(%rsi,%rdx,2), %edx
	addl	$-48, %edx
	movb	(%rcx), %sil
	incq	%rcx
	jmp	.Lut_real_BB0_16
.Lut_real_BB0_17:
	movl	%edx, %r12d
	negl	%r12d
	cmpb	$45, -1(%rax)
	cmovnel	%edx, %r12d
	subl	%ebp, %r12d
	leal	1(%r12), %r15d
	movq	%rbx, %rdi
	xorl	%esi, %esi
	callq	strtod@PLT
	movapd	16(%rsp), %xmm1
	ucomisd	%xmm1, %xmm0
	jne	.Lut_real_BB0_20
	jnp	.Lut_real_BB0_18
.Lut_real_BB0_20:
	xorl	%eax, %eax
	ucomisd	%xmm0, %xmm1
	seta	%al
	leaq	-1(,%rax,2), %r14
	addq	%r13, %r14
	ucomisd	%xmm1, %xmm0
	jbe	.Lut_real_BB0_21
	movl	$1, %eax
	cmpl	$2, %ebp
	jb	.Lut_real_BB0_25
	movl	12(%rsp), %ecx
.Lut_real_BB0_24:
	addq	%rax, %rax
	leaq	(%rax,%rax,4), %rax
	decl	%ecx
	jne	.Lut_real_BB0_24
.Lut_real_BB0_25:
	cmpq	%rax, %r13
	leaq	(%r13,%r13,4), %rax
	leaq	-1(%rax,%rax), %rax
	cmoveq	%rax, %r14
	cmovnel	%r15d, %r12d
	jmp	.Lut_real_BB0_26
.Lut_real_BB0_21:
	movl	%r15d, %r12d
.Lut_real_BB0_26:
	movl	$64, %esi
	movq	%rbx, %rdi
	leaq	.Lut_real_.str.6(%rip), %rdx
	movq	%r14, %rcx
	movl	%r12d, %r8d
	xorl	%eax, %eax
	callq	snprintf@PLT
	movq	%rbx, %rdi
	xorl	%esi, %esi
	callq	strtod@PLT
	movapd	16(%rsp), %xmm1
	ucomisd	%xmm1, %xmm0
	jne	.Lut_real_BB0_9
	jnp	.Lut_real_BB0_27
.Lut_real_BB0_9:
	incl	%ebp
	incl	12(%rsp)
	movl	%r15d, %r12d
	movq	%r13, %r14
	cmpl	$18, %ebp
	jne	.Lut_real_BB0_10
	jmp	.Lut_real_BB0_27
.Lut_real_BB0_18:
	movl	%r15d, %r12d
	movq	%r13, %r14
.Lut_real_BB0_27:
	movabsq	$-3689348814741910323, %rcx
	movq	%r14, %rax
	imulq	%rcx, %rax
	rorq	%rax
	movabsq	$1844674407370955161, %rdx
	cmpq	%rdx, %rax
	ja	.Lut_real_BB0_30
	movabsq	$1844674407370955162, %rsi
.Lut_real_BB0_29:
	movq	%r14, %rax
	mulq	%rcx
	movq	%rdx, %r14
	shrq	$3, %r14
	incl	%r12d
	movq	%r14, %rax
	imulq	%rcx, %rax
	rorq	%rax
	cmpq	%rsi, %rax
	jb	.Lut_real_BB0_29
.Lut_real_BB0_30:
	leaq	.Lut_real_.str.7(%rip), %rdx
	leaq	32(%rsp), %rdi
	movl	$24, %esi
	movq	%r14, %rcx
	xorl	%eax, %eax
	callq	snprintf@PLT
	movl	%eax, %r14d
	leal	(%r14,%r12), %r15d
	xorpd	%xmm0, %xmm0
	ucomisd	64(%rsp), %xmm0
	jbe	.Lut_real_BB0_32
	leaq	81(%rsp), %rbx
	movb	$45, -1(%rbx)
.Lut_real_BB0_32:
	leal	-22(%r15), %eax
	cmpl	$-28, %eax
	ja	.Lut_real_BB0_37
	leal	(%r14,%r12), %ebp
	decl	%ebp
	movb	32(%rsp), %al
	movb	%al, (%rbx)
	cmpl	$2, %r14d
	jl	.Lut_real_BB0_34
	leaq	2(%rbx), %rdi
	movb	$46, 1(%rbx)
	leaq	33(%rsp), %rsi
	leal	-1(%r14), %edx
	callq	memcpy@PLT
	addl	$-2, %r14d
	addq	%r14, %rbx
	addq	$3, %rbx
	jmp	.Lut_real_BB0_36
.Lut_real_BB0_37:
	testl	%r15d, %r15d
	jg	.Lut_real_BB0_41
	movw	$11824, (%rbx)
	leaq	2(%rbx), %rdi
	testl	%r15d, %r15d
	js	.Lut_real_BB0_40
	movq	%rdi, %rbx
	jmp	.Lut_real_BB0_41
.Lut_real_BB0_34:
	incq	%rbx
.Lut_real_BB0_36:
	leaq	80(%rsp), %rsi
	subq	%rbx, %rsi
	addq	$64, %rsi
	leaq	.Lut_real_.str.8(%rip), %rdx
	movq	%rbx, %rdi
	movl	%ebp, %ecx
	xorl	%eax, %eax
	callq	snprintf@PLT
	jmp	.Lut_real_BB0_50
.Lut_real_BB0_40:
	movl	%r15d, %r12d
	notl	%r12d
	leaq	1(%r12), %rdx
	movl	$48, %esi
	callq	memset@PLT
	addq	%r12, %rbx
	addq	$3, %rbx
.Lut_real_BB0_41:
	cmpl	%r14d, %r15d
	movl	%r14d, %edx
	cmovgl	%r15d, %edx
	testl	%edx, %edx
	jle	.Lut_real_BB0_49
	movl	%r15d, %eax
	movslq	%r14d, %rcx
	movl	%edx, %edx
	xorl	%esi, %esi
.Lut_real_BB0_43:
	testq	%rsi, %rsi
	je	.Lut_real_BB0_46
	cmpq	%rsi, %rax
	jne	.Lut_real_BB0_46
	movb	$46, (%rbx)
	incq	%rbx
.Lut_real_BB0_46:
	movb	$48, %dil
	cmpq	%rcx, %rsi
	jge	.Lut_real_BB0_48
	movb	32(%rsp,%rsi), %dil
.Lut_real_BB0_48:
	movb	%dil, (%rbx)
	incq	%rbx
	incq	%rsi
	cmpq	%rsi, %rdx
	jne	.Lut_real_BB0_43
.Lut_real_BB0_49:
	movb	$0, (%rbx)
.Lut_real_BB0_50:
	movq	stdout@GOTPCREL(%rip), %rax
	movq	(%rax), %rsi
	leaq	80(%rsp), %rdi
	callq	fputs@PLT
	addq	$152, %rsp
	popq	%rbx
	popq	%r12
	popq	%r13
	popq	%r14
	popq	%r15
	popq	%rbp
	retq
.Lut_real_BB0_1:
	movq	stdout@GOTPCREL(%rip), %rax
	movq	(%rax), %rsi
	leaq	.Lut_real_.str(%rip), %rdi
	jmp	.Lut_real_BB0_5
.Lut_real_func_end0:
	.size	ut_print_real, .Lut_real_func_end0-ut_print_real
	.section	.rodata.cst16,"aM",@progbits,16
	.p2align	4, 0x0
.Lut_real_CPI1_0:
	.quad	0x7fffffffffffffff
	.quad	0x7fffffffffffffff
.Lut_real_CPI1_4:
	.quad	0x8000000000000000
	.quad	0x8000000000000000
	.section	.rodata.cst8,"aM",@progbits,8
	.p2align	3, 0x0
.Lut_real_CPI1_1:
	.quad	0x7ff8000000000000
.Lut_real_CPI1_2:
	.quad	0x7ff0000000000000
.Lut_real_CPI1_3:
	.quad	0x3fe0000000000000
	.text
	.type	ut_real_remainder,@function
ut_real_remainder:
	ucomisd	%xmm0, %xmm1
	movsd	.Lut_real_CPI1_1(%rip), %xmm3
	jp	.Lut_real_BB1_5
	movapd	.Lut_real_CPI1_0(%rip), %xmm4
	movapd	%xmm0, %xmm2
	andpd	%xmm4, %xmm2
	ucomisd	.Lut_real_CPI1_2(%rip), %xmm2
	jae	.Lut_real_BB1_5
	xorpd	%xmm5, %xmm5
	ucomisd	%xmm5, %xmm1
	jne	.Lut_real_BB1_3
	jnp	.Lut_real_BB1_5
.Lut_real_BB1_3:
	andpd	%xmm4, %xmm1
	ucomisd	%xmm2, %xmm1
	jbe	.Lut_real_BB1_6
	movapd	%xmm0, %xmm3
.Lut_real_BB1_5:
	movapd	%xmm3, %xmm0
	retq
.Lut_real_BB1_6:
	movapd	%xmm1, %xmm3
	addsd	%xmm1, %xmm3
	ucomisd	%xmm3, %xmm2
	jae	.Lut_real_BB1_12
	movapd	%xmm1, %xmm3
	jmp	.Lut_real_BB1_8
.Lut_real_BB1_12:
	movapd	%xmm1, %xmm3
.Lut_real_BB1_13:
	addsd	%xmm3, %xmm3
	movapd	%xmm3, %xmm4
	addsd	%xmm3, %xmm4
	ucomisd	%xmm4, %xmm2
	jae	.Lut_real_BB1_13
.Lut_real_BB1_8:
	ucomisd	%xmm1, %xmm3
	jb	.Lut_real_BB1_11
	movsd	.Lut_real_CPI1_3(%rip), %xmm4
.Lut_real_BB1_10:
	movapd	%xmm3, %xmm5
	cmpnlesd	%xmm2, %xmm5
	andnpd	%xmm3, %xmm5
	subsd	%xmm5, %xmm2
	mulsd	%xmm4, %xmm3
	ucomisd	%xmm1, %xmm3
	jae	.Lut_real_BB1_10
.Lut_real_BB1_11:
	andpd	.Lut_real_CPI1_4(%rip), %xmm0
	andpd	.Lut_real_CPI1_0(%rip), %xmm2
	orpd	%xmm0, %xmm2
	movapd	%xmm2, %xmm0
	retq
.Lut_real_func_end1:
	.size	ut_real_remainder, .Lut_real_func_end1-ut_real_remainder
	.type	.Lut_real_.str,@object
	.section	.rodata.str1.1,"aMS",@progbits,1
.Lut_real_.str:
	.asciz	"NaN"
	.size	.Lut_real_.str, 4
	.type	.Lut_real_.str.1,@object
.Lut_real_.str.1:
	.asciz	"-Infinity"
	.size	.Lut_real_.str.1, 10
	.type	.Lut_real_.str.2,@object
.Lut_real_.str.2:
	.asciz	"Infinity"
	.size	.Lut_real_.str.2, 9
	.type	.Lut_real_.str.3,@object
.Lut_real_.str.3:
	.asciz	"-0"
	.size	.Lut_real_.str.3, 3
	.type	.Lut_real_.str.4,@object
.Lut_real_.str.4:
	.asciz	"0"
	.size	.Lut_real_.str.4, 2
	.type	.Lut_real_.str.5,@object
.Lut_real_.str.5:
	.asciz	"%.*e"
	.size	.Lut_real_.str.5, 5
	.type	.Lut_real_.str.6,@object
.Lut_real_.str.6:
	.asciz	"%llue%d"
	.size	.Lut_real_.str.6, 8
	.type	.Lut_real_.str.7,@object
.Lut_real_.str.7:
	.asciz	"%llu"
	.size	.Lut_real_.str.7, 5
	.type	.Lut_real_.str.8,@object
.Lut_real_.str.8:
	.asciz	"e%+d"
	.size	.Lut_real_.str.8, 5

    .section .note.GNU-stack,"",@progbits
