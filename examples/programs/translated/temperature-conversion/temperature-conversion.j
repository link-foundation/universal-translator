.class public Program
.super java/lang/Object

; Convert temperatures between Celsius and Fahrenheit
.method public static toFahrenheit(D)D
    .limit stack 7
    .limit locals 2
    .var 0 is celsius D
    dload 0
    ldc2_w 9.0
    dmul
    ldc2_w 5.0
    ddiv
    ldc2_w 32.0
    dadd
    dreturn
.end method

.method public static toCelsius(D)D
    .limit stack 7
    .limit locals 2
    .var 0 is fahrenheit D
    dload 0
    ldc2_w 32.0
    dsub
    ldc2_w 5.0
    dmul
    ldc2_w 9.0
    ddiv
    dreturn
.end method

.method public static main([Ljava/lang/String;)V
    .limit stack 5
    .limit locals 1
    ldc2_w 37.5
    invokestatic Program/toFahrenheit(D)D
    invokestatic Program/printReal(D)V
    getstatic java/lang/System/out Ljava/io/PrintStream;
    invokevirtual java/io/PrintStream/println()V
    ldc2_w -17.5
    invokestatic Program/toFahrenheit(D)D
    invokestatic Program/printReal(D)V
    getstatic java/lang/System/out Ljava/io/PrintStream;
    invokevirtual java/io/PrintStream/println()V
    ldc2_w 99.5
    invokestatic Program/toCelsius(D)D
    invokestatic Program/printReal(D)V
    getstatic java/lang/System/out Ljava/io/PrintStream;
    invokevirtual java/io/PrintStream/println()V
    ldc2_w 0.5
    invokestatic Program/toCelsius(D)D
    invokestatic Program/printReal(D)V
    getstatic java/lang/System/out Ljava/io/PrintStream;
    invokevirtual java/io/PrintStream/println()V
    return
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
