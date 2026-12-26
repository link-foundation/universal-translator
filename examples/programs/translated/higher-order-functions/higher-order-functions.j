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
    lload 0
    ldc "tag"
    invokestatic MachineHostIO/text_value(Ljava/lang/String;)J
    invokestatic MachineHostIO/map_get(JJ)J
    ldc2_w 1
    lcmp
    ifne L3
    lload 2
    invokestatic Program/double(J)J
    lreturn
    goto L4
L3:
L4:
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

.method public static ut_fn_make1()J
    .limit stack 9
    .limit locals 2
    .var 0 is ut_fn_env J
    invokestatic MachineHostIO/map_create()J
    lstore 0
    lload 0
    ldc "tag"
    invokestatic MachineHostIO/text_value(Ljava/lang/String;)J
    ldc2_w 1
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
    ladd
    lreturn
.end method

.method public static double(J)J
    .limit stack 7
    .limit locals 2
    .var 0 is value J
    lload 0
    ldc2_w 2
    lmul
    lreturn
.end method

.method public static applyTwice(JJ)J
    .limit stack 9
    .limit locals 4
    .var 0 is callback J
    .var 2 is value J
    lload 0
    lload 0
    lload 2
    invokestatic Program/ut_fn_apply(JJ)J
    invokestatic Program/ut_fn_apply(JJ)J
    lreturn
.end method

.method public static main([Ljava/lang/String;)V
    .limit stack 7
    .limit locals 3
    .var 1 is operation J
    invokestatic Program/ut_fn_make1()J
    lstore 1
    lload 1
    ldc2_w 7
    invokestatic Program/applyTwice(JJ)J
    getstatic java/lang/System/out Ljava/io/PrintStream;
    dup_x2
    pop
    invokevirtual java/io/PrintStream/print(J)V
    getstatic java/lang/System/out Ljava/io/PrintStream;
    invokevirtual java/io/PrintStream/println()V
    invokestatic Program/ut_fn_make0()J
    ldc2_w 7
    invokestatic Program/applyTwice(JJ)J
    getstatic java/lang/System/out Ljava/io/PrintStream;
    dup_x2
    pop
    invokevirtual java/io/PrintStream/print(J)V
    getstatic java/lang/System/out Ljava/io/PrintStream;
    invokevirtual java/io/PrintStream/println()V
    return
.end method
