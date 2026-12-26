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
    invokestatic Program/square(J)J
    lreturn
    goto L4
L3:
L4:
    lload 0
    ldc "tag"
    invokestatic MachineHostIO/text_value(Ljava/lang/String;)J
    invokestatic MachineHostIO/map_get(JJ)J
    ldc2_w 2
    lcmp
    ifne L5
    lload 2
    invokestatic Program/addOne(J)J
    lreturn
    goto L6
L5:
L6:
    ldc2_w 0
    lreturn
.end method

.method public static ut_fn_make0(JJ)J
    .limit stack 9
    .limit locals 6
    .var 0 is ut_fn_slot0 J
    .var 2 is ut_fn_slot1 J
    .var 4 is ut_fn_env J
    invokestatic MachineHostIO/map_create()J
    lstore 4
    lload 4
    ldc "tag"
    invokestatic MachineHostIO/text_value(Ljava/lang/String;)J
    ldc2_w 0
    invokestatic MachineHostIO/map_set(JJJ)J
    pop2
    lload 4
    ldc "0"
    invokestatic MachineHostIO/text_value(Ljava/lang/String;)J
    lload 0
    invokestatic MachineHostIO/map_set(JJJ)J
    pop2
    lload 4
    ldc "1"
    invokestatic MachineHostIO/text_value(Ljava/lang/String;)J
    lload 2
    invokestatic MachineHostIO/map_set(JJJ)J
    pop2
    lload 4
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

.method public static ut_fn_make2()J
    .limit stack 9
    .limit locals 2
    .var 0 is ut_fn_env J
    invokestatic MachineHostIO/map_create()J
    lstore 0
    lload 0
    ldc "tag"
    invokestatic MachineHostIO/text_value(Ljava/lang/String;)J
    ldc2_w 2
    invokestatic MachineHostIO/map_set(JJJ)J
    pop2
    lload 0
    lreturn
.end method

.method public static ut_fn_eval0(JJ)J
    .limit stack 9
    .limit locals 4
    .var 0 is ut_fn_env J
    .var 2 is value J
    lload 0
    ldc "1"
    invokestatic MachineHostIO/text_value(Ljava/lang/String;)J
    invokestatic MachineHostIO/map_get(JJ)J
    lload 0
    ldc "0"
    invokestatic MachineHostIO/text_value(Ljava/lang/String;)J
    invokestatic MachineHostIO/map_get(JJ)J
    lload 2
    invokestatic Program/ut_fn_apply(JJ)J
    invokestatic Program/ut_fn_apply(JJ)J
    lreturn
.end method

.method public static square(J)J
    .limit stack 7
    .limit locals 2
    .var 0 is value J
    lload 0
    lload 0
    lmul
    lreturn
.end method

.method public static addOne(J)J
    .limit stack 7
    .limit locals 2
    .var 0 is value J
    lload 0
    ldc2_w 1
    ladd
    lreturn
.end method

.method public static compose(JJ)J
    .limit stack 7
    .limit locals 4
    .var 0 is outer_ J
    .var 2 is inner_ J
    lload 2
    lload 0
    invokestatic Program/ut_fn_make0(JJ)J
    lreturn
.end method

.method public static main([Ljava/lang/String;)V
    .limit stack 7
    .limit locals 5
    .var 1 is squareAfterAdd J
    .var 3 is addAfterSquare J
    invokestatic Program/ut_fn_make1()J
    invokestatic Program/ut_fn_make2()J
    invokestatic Program/compose(JJ)J
    lstore 1
    invokestatic Program/ut_fn_make2()J
    invokestatic Program/ut_fn_make1()J
    invokestatic Program/compose(JJ)J
    lstore 3
    lload 1
    ldc2_w 4
    invokestatic Program/ut_fn_apply(JJ)J
    getstatic java/lang/System/out Ljava/io/PrintStream;
    dup_x2
    pop
    invokevirtual java/io/PrintStream/print(J)V
    getstatic java/lang/System/out Ljava/io/PrintStream;
    invokevirtual java/io/PrintStream/println()V
    lload 3
    ldc2_w 4
    invokestatic Program/ut_fn_apply(JJ)J
    getstatic java/lang/System/out Ljava/io/PrintStream;
    dup_x2
    pop
    invokevirtual java/io/PrintStream/print(J)V
    getstatic java/lang/System/out Ljava/io/PrintStream;
    invokevirtual java/io/PrintStream/println()V
    lload 1
    lload 3
    invokestatic Program/compose(JJ)J
    ldc2_w 2
    invokestatic Program/ut_fn_apply(JJ)J
    getstatic java/lang/System/out Ljava/io/PrintStream;
    dup_x2
    pop
    invokevirtual java/io/PrintStream/print(J)V
    getstatic java/lang/System/out Ljava/io/PrintStream;
    invokevirtual java/io/PrintStream/println()V
    return
.end method
