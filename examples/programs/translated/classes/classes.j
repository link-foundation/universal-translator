.class public Program
.super java/lang/Object

.method public static ut_obj_new436f756e746572(J)J
    .limit stack 9
    .limit locals 4
    .var 0 is value J
    .var 2 is ut_obj_self J
    invokestatic MachineHostIO/map_create()J
    lstore 2
    lload 2
    ldc "tag"
    invokestatic MachineHostIO/text_value(Ljava/lang/String;)J
    ldc2_w 0
    invokestatic MachineHostIO/map_set(JJJ)J
    pop2
    lload 2
    ldc ".value"
    invokestatic MachineHostIO/text_value(Ljava/lang/String;)J
    lload 0
    invokestatic MachineHostIO/map_set(JJJ)J
    pop2
    lload 2
    lreturn
.end method

.method public static ut_obj_body0v696e637265617365(JJ)J
    .limit stack 11
    .limit locals 4
    .var 0 is ut_obj_self J
    .var 2 is amount J
    lload 0
    ldc ".value"
    invokestatic MachineHostIO/text_value(Ljava/lang/String;)J
    lload 0
    ldc ".value"
    invokestatic MachineHostIO/text_value(Ljava/lang/String;)J
    invokestatic MachineHostIO/map_get(JJ)J
    lload 2
    ladd
    invokestatic MachineHostIO/map_set(JJJ)J
    pop2
    ldc2_w 0
    lreturn
.end method

.method public static ut_obj_body0r72656164(J)J
    .limit stack 7
    .limit locals 2
    .var 0 is ut_obj_self J
    lload 0
    ldc ".value"
    invokestatic MachineHostIO/text_value(Ljava/lang/String;)J
    invokestatic MachineHostIO/map_get(JJ)J
    lreturn
.end method

.method public static ut_obj_call696e637265617365(JJ)J
    .limit stack 7
    .limit locals 4
    .var 0 is ut_obj_self J
    .var 2 is ut_obj_arg1 J
    lload 0
    ldc "tag"
    invokestatic MachineHostIO/text_value(Ljava/lang/String;)J
    invokestatic MachineHostIO/map_get(JJ)J
    ldc2_w 0
    lcmp
    ifne L1
    lload 0
    lload 2
    invokestatic Program/ut_obj_body0v696e637265617365(JJ)J
    lreturn
    goto L2
L1:
L2:
    lload 0
    ldc "missing method"
    invokestatic MachineHostIO/text_value(Ljava/lang/String;)J
    invokestatic MachineHostIO/map_get(JJ)J
    lreturn
.end method

.method public static ut_obj_call72656164(J)J
    .limit stack 7
    .limit locals 2
    .var 0 is ut_obj_self J
    lload 0
    ldc "tag"
    invokestatic MachineHostIO/text_value(Ljava/lang/String;)J
    invokestatic MachineHostIO/map_get(JJ)J
    ldc2_w 0
    lcmp
    ifne L1
    lload 0
    invokestatic Program/ut_obj_body0r72656164(J)J
    lreturn
    goto L2
L1:
L2:
    lload 0
    ldc "missing method"
    invokestatic MachineHostIO/text_value(Ljava/lang/String;)J
    invokestatic MachineHostIO/map_get(JJ)J
    lreturn
.end method

.method public static main([Ljava/lang/String;)V
    .limit stack 7
    .limit locals 5
    .var 1 is first J
    .var 3 is second J
    ldc2_w 3
    invokestatic Program/ut_obj_new436f756e746572(J)J
    lstore 1
    ldc2_w 7
    invokestatic Program/ut_obj_new436f756e746572(J)J
    lstore 3
    lload 1
    ldc2_w 2
    invokestatic Program/ut_obj_call696e637265617365(JJ)J
    pop2
    lload 1
    invokestatic Program/ut_obj_call72656164(J)J
    getstatic java/lang/System/out Ljava/io/PrintStream;
    dup_x2
    pop
    invokevirtual java/io/PrintStream/print(J)V
    getstatic java/lang/System/out Ljava/io/PrintStream;
    invokevirtual java/io/PrintStream/println()V
    lload 3
    invokestatic Program/ut_obj_call72656164(J)J
    getstatic java/lang/System/out Ljava/io/PrintStream;
    dup_x2
    pop
    invokevirtual java/io/PrintStream/print(J)V
    getstatic java/lang/System/out Ljava/io/PrintStream;
    invokevirtual java/io/PrintStream/println()V
    return
.end method
