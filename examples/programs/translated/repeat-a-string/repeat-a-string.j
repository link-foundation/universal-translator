.class public Program
.super java/lang/Object

; Repeat a text a given number of times
.method public static repeat(JJ)J
    .limit stack 7
    .limit locals 8
    .var 0 is text J
    .var 2 is count J
    .var 4 is result J
    .var 6 is index J
    ; @types text text _ text _
    ldc ""
    invokestatic MachineHostIO/text_value(Ljava/lang/String;)J
    lstore 4
    ldc2_w 0
    lstore 6
L1:
    lload 6
    lload 2
    lcmp
    ifge L2
    lload 4
    lload 0
    invokestatic MachineHostIO/join_text(JJ)J
    lstore 4
    lload 6
    ldc2_w 1
    ladd
    lstore 6
    goto L1
L2:
    lload 4
    lreturn
.end method

.method public static main([Ljava/lang/String;)V
    .limit stack 7
    .limit locals 1
    ldc "ha"
    invokestatic MachineHostIO/text_value(Ljava/lang/String;)J
    ldc2_w 5
    invokestatic Program/repeat(JJ)J
    invokestatic MachineHostIO/print_text_value(J)V
    getstatic java/lang/System/out Ljava/io/PrintStream;
    invokevirtual java/io/PrintStream/println()V
    ldc "*"
    invokestatic MachineHostIO/text_value(Ljava/lang/String;)J
    ldc2_w 3
    invokestatic Program/repeat(JJ)J
    invokestatic MachineHostIO/print_text_value(J)V
    getstatic java/lang/System/out Ljava/io/PrintStream;
    invokevirtual java/io/PrintStream/println()V
    return
.end method
