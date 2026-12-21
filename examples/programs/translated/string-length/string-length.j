; Count the scalar values in a text

.class public Program
.super java/lang/Object

.method public static main([Ljava/lang/String;)V
    .limit stack 5
    .limit locals 3
    .var 1 is input J
    ; @types _ text
    ldc "a\ud83d\ude00e\u0301"
    invokestatic MachineHostIO/text_value(Ljava/lang/String;)J
    lstore 1
    lload 1
    invokestatic MachineHostIO/text_scalar_length(J)J
    getstatic java/lang/System/out Ljava/io/PrintStream;
    dup_x2
    pop
    invokevirtual java/io/PrintStream/print(J)V
    getstatic java/lang/System/out Ljava/io/PrintStream;
    invokevirtual java/io/PrintStream/println()V
    ldc ""
    invokestatic MachineHostIO/text_value(Ljava/lang/String;)J
    invokestatic MachineHostIO/text_scalar_length(J)J
    getstatic java/lang/System/out Ljava/io/PrintStream;
    dup_x2
    pop
    invokevirtual java/io/PrintStream/print(J)V
    getstatic java/lang/System/out Ljava/io/PrintStream;
    invokevirtual java/io/PrintStream/println()V
    return
.end method
