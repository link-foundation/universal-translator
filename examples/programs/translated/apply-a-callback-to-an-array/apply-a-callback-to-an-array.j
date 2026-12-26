.class public Program
.super java/lang/Object

.method public static ut_fn_apply(JJ)J
    .limit stack 7
    .limit locals 4
    .var 0 is ut_fn_env J
    .var 2 is ut_fn_arg J
    lload 0
    ldc "tag"
    invokestatic MachineHostIO/text_value(Ljava/lang/String;)J
    invokestatic MachineHostIO/map_get(JJ)J
    ldc2_w 0
    lcmp
    ifne L1
    lload 0
    lload 2
    invokestatic Program/ut_fn_eval0(JJ)J
    lreturn
    goto L2
L1:
L2:
    ldc2_w 0
    lreturn
.end method

.method public static ut_fn_make0()J
    .limit stack 9
    .limit locals 2
    .var 0 is ut_fn_env J
    invokestatic MachineHostIO/map_create()J
    lstore 0
    lload 0
    ldc "tag"
    invokestatic MachineHostIO/text_value(Ljava/lang/String;)J
    ldc2_w 0
    invokestatic MachineHostIO/map_set(JJJ)J
    pop2
    lload 0
    lreturn
.end method

.method public static ut_fn_eval0(JJ)J
    .limit stack 7
    .limit locals 4
    .var 0 is ut_fn_env J
    .var 2 is value J
    lload 2
    ldc2_w 3
    lmul
    lreturn
.end method

.method public static applyToEach(J)V
    .limit stack 11
    .limit locals 8
    .var 0 is callback J
    .var 2 is values [J
    .var 4 is index J
    .var 6 is value J
    ldc2_w 3
    ldc2_w 0
    invokestatic Program/newArray(JJ)[J
    dup
    ldc2_w 0
    l2i
    ldc2_w 1
    lastore
    dup
    ldc2_w 1
    l2i
    ldc2_w 2
    lastore
    dup
    ldc2_w 2
    l2i
    ldc2_w 3
    lastore
    astore 2
    ldc2_w 0
    lstore 4
L1:
    lload 4
    aload 2
    arraylength
    i2l
    lcmp
    ifge L2
    aload 2
    lload 4
    l2i
    laload
    lstore 6
    lload 0
    lload 6
    invokestatic Program/ut_fn_apply(JJ)J
    getstatic java/lang/System/out Ljava/io/PrintStream;
    dup_x2
    pop
    invokevirtual java/io/PrintStream/print(J)V
    getstatic java/lang/System/out Ljava/io/PrintStream;
    invokevirtual java/io/PrintStream/println()V
    lload 4
    ldc2_w 1
    ladd
    lstore 4
    goto L1
L2:
    return
.end method

.method public static main([Ljava/lang/String;)V
    .limit stack 5
    .limit locals 1
    invokestatic Program/ut_fn_make0()J
    invokestatic Program/applyToEach(J)V
    return
.end method

.method private static newArray(JJ)[J
    .limit stack 5
    .limit locals 4
    lload 0
    l2i
    newarray long
    dup
    lload 2
    invokestatic java/util/Arrays/fill([JJ)V
    areturn
.end method
