; Print each line of a UTF-8 file.

.class public Program
.super java/lang/Object

.method public static main([Ljava/lang/String;)V
    .limit stack 7
    .limit locals 7
    .var 1 is lines [J
    .var 3 is index J
    .var 5 is line J
    ; @types _ array<text> _ text
    ldc "input.txt"
    invokestatic MachineHostIO/text_value(Ljava/lang/String;)J
    invokestatic MachineHostIO/read_file_lines(J)[J
    astore 1
    ldc2_w 0
    lstore 3
L1:
    lload 3
    aload 1
    arraylength
    i2l
    lcmp
    ifge L2
    aload 1
    lload 3
    l2i
    laload
    lstore 5
    lload 5
    invokestatic MachineHostIO/print_text_value(J)V
    getstatic java/lang/System/out Ljava/io/PrintStream;
    invokevirtual java/io/PrintStream/println()V
    lload 3
    ldc2_w 1
    ladd
    lstore 3
    goto L1
L2:
    return
.end method
