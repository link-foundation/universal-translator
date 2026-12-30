.class public Program
.super java/lang/Object

.method public static ut_obj_new537175617265(J)J
    .limit stack 9
    .limit locals 4
    .var 0 is side J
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
    ldc ".side"
    invokestatic MachineHostIO/text_value(Ljava/lang/String;)J
    lload 0
    invokestatic MachineHostIO/map_set(JJJ)J
    pop2
    lload 2
    lreturn
.end method

.method public static ut_obj_body0r61726561(J)J
    .limit stack 9
    .limit locals 2
    .var 0 is ut_obj_self J
    lload 0
    ldc ".side"
    invokestatic MachineHostIO/text_value(Ljava/lang/String;)J
    invokestatic MachineHostIO/map_get(JJ)J
    lload 0
    ldc ".side"
    invokestatic MachineHostIO/text_value(Ljava/lang/String;)J
    invokestatic MachineHostIO/map_get(JJ)J
    lmul
    lreturn
.end method

.method public static ut_obj_new52656374616e676c65(JJ)J
    .limit stack 9
    .limit locals 6
    .var 0 is width J
    .var 2 is height J
    .var 4 is ut_obj_self J
    invokestatic MachineHostIO/map_create()J
    lstore 4
    lload 4
    ldc "tag"
    invokestatic MachineHostIO/text_value(Ljava/lang/String;)J
    ldc2_w 1
    invokestatic MachineHostIO/map_set(JJJ)J
    pop2
    lload 4
    ldc ".width"
    invokestatic MachineHostIO/text_value(Ljava/lang/String;)J
    lload 0
    invokestatic MachineHostIO/map_set(JJJ)J
    pop2
    lload 4
    ldc ".height"
    invokestatic MachineHostIO/text_value(Ljava/lang/String;)J
    lload 2
    invokestatic MachineHostIO/map_set(JJJ)J
    pop2
    lload 4
    lreturn
.end method

.method public static ut_obj_body1r61726561(J)J
    .limit stack 9
    .limit locals 2
    .var 0 is ut_obj_self J
    lload 0
    ldc ".width"
    invokestatic MachineHostIO/text_value(Ljava/lang/String;)J
    invokestatic MachineHostIO/map_get(JJ)J
    lload 0
    ldc ".height"
    invokestatic MachineHostIO/text_value(Ljava/lang/String;)J
    invokestatic MachineHostIO/map_get(JJ)J
    lmul
    lreturn
.end method

.method public static ut_obj_call61726561(J)J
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
    invokestatic Program/ut_obj_body0r61726561(J)J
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
    lload 0
    invokestatic Program/ut_obj_body1r61726561(J)J
    lreturn
    goto L4
L3:
L4:
    lload 0
    ldc "missing method"
    invokestatic MachineHostIO/text_value(Ljava/lang/String;)J
    invokestatic MachineHostIO/map_get(JJ)J
    lreturn
.end method

.method public static showArea(J)V
    .limit stack 5
    .limit locals 2
    .var 0 is shape J
    lload 0
    invokestatic Program/ut_obj_call61726561(J)J
    getstatic java/lang/System/out Ljava/io/PrintStream;
    dup_x2
    pop
    invokevirtual java/io/PrintStream/print(J)V
    getstatic java/lang/System/out Ljava/io/PrintStream;
    invokevirtual java/io/PrintStream/println()V
    return
.end method

.method public static main([Ljava/lang/String;)V
    .limit stack 7
    .limit locals 1
    ldc2_w 4
    invokestatic Program/ut_obj_new537175617265(J)J
    invokestatic Program/showArea(J)V
    ldc2_w 4
    ldc2_w 5
    invokestatic Program/ut_obj_new52656374616e676c65(JJ)J
    invokestatic Program/showArea(J)V
    return
.end method
