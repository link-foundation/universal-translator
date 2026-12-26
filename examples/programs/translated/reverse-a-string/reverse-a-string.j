; Reverse the scalar values in a text

.class public Program
.super java/lang/Object

.method public static main([Ljava/lang/String;)V
    .limit stack 7
    .limit locals 11
    .var 1 is input J
    .var 3 is reversed J
    .var 5 is characters [J
    .var 7 is index J
    .var 9 is scalar J
    ; @types _ text text array<text> _ text
    ldc "a\ud83d\ude00e\u0301"
    invokestatic MachineHostIO/text_value(Ljava/lang/String;)J
    lstore 1
    ldc ""
    invokestatic MachineHostIO/text_value(Ljava/lang/String;)J
    lstore 3
    lload 1
    invokestatic MachineHostIO/text_scalar_characters(J)[J
    astore 5
    ldc2_w 0
    lstore 7
L1:
    lload 7
    aload 5
    arraylength
    i2l
    lcmp
    ifge L2
    aload 5
    lload 7
    l2i
    laload
    lstore 9
    lload 9
    lload 3
    invokestatic MachineHostIO/join_text(JJ)J
    lstore 3
    lload 7
    ldc2_w 1
    ladd
    lstore 7
    goto L1
L2:
    lload 3
    invokestatic MachineHostIO/print_text_value(J)V
    getstatic java/lang/System/out Ljava/io/PrintStream;
    invokevirtual java/io/PrintStream/println()V
    return
.end method
