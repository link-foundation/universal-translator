.class public Program
.super java/lang/Object

.method public static main([Ljava/lang/String;)V
    .limit stack 11
    .limit locals 3
    .var 1 is measurements [D
    ; Real array values retain their fractional part when stored and read.
    ldc2_w 2
    ldc2_w 0.0
    invokestatic Program/newRealArray(JD)[D
    dup
    ldc2_w 0
    l2i
    ldc2_w 1.0
    dastore
    dup
    ldc2_w 1
    l2i
    ldc2_w 2.5
    dastore
    astore 1
    aload 1
    ldc2_w 0
    l2i
    aload 1
    ldc2_w 0
    l2i
    daload
    ldc2_w 2.75
    dadd
    dastore
    aload 1
    ldc2_w 1
    l2i
    aload 1
    ldc2_w 1
    l2i
    daload
    ldc2_w 43.0
    dsub
    dastore
    aload 1
    arraylength
    i2l
    getstatic java/lang/System/out Ljava/io/PrintStream;
    dup_x2
    pop
    invokevirtual java/io/PrintStream/print(J)V
    getstatic java/lang/System/out Ljava/io/PrintStream;
    invokevirtual java/io/PrintStream/println()V
    aload 1
    ldc2_w 0
    l2i
    daload
    invokestatic Program/printReal(D)V
    getstatic java/lang/System/out Ljava/io/PrintStream;
    invokevirtual java/io/PrintStream/println()V
    aload 1
    ldc2_w 1
    l2i
    daload
    invokestatic Program/printReal(D)V
    getstatic java/lang/System/out Ljava/io/PrintStream;
    invokevirtual java/io/PrintStream/println()V
    return
.end method

.method private static newRealArray(JD)[D
    .limit stack 5
    .limit locals 4
    lload 0
    l2i
    newarray double
    dup
    dload 2
    invokestatic java/util/Arrays/fill([DD)V
    areturn
.end method

.method private static printReal(D)V
    .limit stack 7
    .limit locals 7
    dload 0
    invokestatic java/lang/Double/isFinite(D)Z
    ifeq special
    dload 0
    dconst_0
    dcmpl
    ifne finite
    getstatic java/lang/System/out Ljava/io/PrintStream;
    dload 0
    invokestatic java/lang/Double/doubleToRawLongBits(D)J
    lconst_0
    lcmp
    iflt negativeZero
    ldc "0"
    goto print
negativeZero:
    ldc "-0"
    goto print
special:
    getstatic java/lang/System/out Ljava/io/PrintStream;
    dload 0
    invokevirtual java/io/PrintStream/print(D)V
    return
finite:
    new java/math/BigDecimal
    dup
    dload 0
    invokespecial java/math/BigDecimal/<init>(D)V
    astore 2
    iconst_1
    istore 3
round:
    aload 2
    new java/math/MathContext
    dup
    iload 3
    getstatic java/math/RoundingMode/HALF_EVEN Ljava/math/RoundingMode;
    invokespecial java/math/MathContext/<init>(ILjava/math/RoundingMode;)V
    invokevirtual java/math/BigDecimal/round(Ljava/math/MathContext;)Ljava/math/BigDecimal;
    astore 4
    aload 4
    invokevirtual java/math/BigDecimal/doubleValue()D
    dload 0
    dcmpl
    ifeq format
    ; A binary power can have an asymmetric rounding interval. Try the
    ; adjacent candidate in the direction of the exact value.
    aload 4
    aload 2
    invokevirtual java/math/BigDecimal/compareTo(Ljava/math/BigDecimal;)I
    ifgt roundDown
    getstatic java/math/RoundingMode/CEILING Ljava/math/RoundingMode;
    goto adjacent
roundDown:
    getstatic java/math/RoundingMode/FLOOR Ljava/math/RoundingMode;
adjacent:
    astore 6
    aload 2
    new java/math/MathContext
    dup
    iload 3
    aload 6
    invokespecial java/math/MathContext/<init>(ILjava/math/RoundingMode;)V
    invokevirtual java/math/BigDecimal/round(Ljava/math/MathContext;)Ljava/math/BigDecimal;
    astore 4
    aload 4
    invokevirtual java/math/BigDecimal/doubleValue()D
    dload 0
    dcmpl
    ifeq format
    iinc 3 1
    goto round
format:
    aload 4
    invokevirtual java/math/BigDecimal/stripTrailingZeros()Ljava/math/BigDecimal;
    astore 4
    aload 4
    invokevirtual java/math/BigDecimal/precision()I
    aload 4
    invokevirtual java/math/BigDecimal/scale()I
    isub
    istore 5
    getstatic java/lang/System/out Ljava/io/PrintStream;
    iload 5
    bipush -5
    if_icmplt scientific
    iload 5
    bipush 21
    if_icmpgt scientific
    aload 4
    invokevirtual java/math/BigDecimal/toPlainString()Ljava/lang/String;
    goto print
scientific:
    aload 4
    invokevirtual java/math/BigDecimal/toString()Ljava/lang/String;
    bipush 69
    bipush 101
    invokevirtual java/lang/String/replace(CC)Ljava/lang/String;
print:
    invokevirtual java/io/PrintStream/print(Ljava/lang/String;)V
    return
.end method
