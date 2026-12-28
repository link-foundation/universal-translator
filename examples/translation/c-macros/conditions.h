#define CS_TABLE_CONDITIONS(a)								\
	a(CS_MEMPROT_READ,  cs_arg_bitop, Extra(num = PROT_READ))  \
	a(CS_MEMPROT_WRITE, cs_arg_bitop, Extra(num = PROT_WRITE))  \
	a(CS_MEMPROT_EXEC,  cs_arg_bitop, Extra(num = PROT_EXEC))	\
