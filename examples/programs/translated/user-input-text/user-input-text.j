; Read and print one line supplied on standard input.

.class public Program
.super java/lang/Object

.method public static main([Ljava/lang/String;)V
    .limit stack 5
    .limit locals 3
    .var 1 is line J
    ; @types _ text
    invokestatic MachineHostIO/read_line()J
    lstore 1
    lload 1
    invokestatic MachineHostIO/print_text_value(J)V
    getstatic java/lang/System/out Ljava/io/PrintStream;
    invokevirtual java/io/PrintStream/println()V
    return
.end method
