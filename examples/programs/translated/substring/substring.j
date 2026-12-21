; Extract a range by scalar position

.class public Program
.super java/lang/Object

.method public static main([Ljava/lang/String;)V
    .limit stack 9
    .limit locals 3
    .var 1 is input J
    ; @types _ text
    ldc "a\ud83d\ude00e\u0301z"
    invokestatic MachineHostIO/text_value(Ljava/lang/String;)J
    lstore 1
    lload 1
    ldc2_w 1
    ldc2_w 4
    invokestatic MachineHostIO/text_scalar_slice(JJJ)J
    invokestatic MachineHostIO/print_text_value(J)V
    getstatic java/lang/System/out Ljava/io/PrintStream;
    invokevirtual java/io/PrintStream/println()V
    lload 1
    ldc2_w -2
    ldc2_w 2
    invokestatic MachineHostIO/text_scalar_slice(JJJ)J
    invokestatic MachineHostIO/print_text_value(J)V
    getstatic java/lang/System/out Ljava/io/PrintStream;
    invokevirtual java/io/PrintStream/println()V
    lload 1
    ldc2_w 4
    ldc2_w 2
    invokestatic MachineHostIO/text_scalar_slice(JJJ)J
    invokestatic MachineHostIO/print_text_value(J)V
    getstatic java/lang/System/out Ljava/io/PrintStream;
    invokevirtual java/io/PrintStream/println()V
    return
.end method
