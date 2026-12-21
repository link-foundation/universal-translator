.class public TextHost
.super java/lang/Object

.method public static main([Ljava/lang/String;)V
    .limit stack 6
    .limit locals 3
    invokestatic MachineHostIO/read_line()J
    lstore_1

    getstatic java/lang/System/out Ljava/io/PrintStream;
    lload_1
    invokestatic MachineHostIO/text_scalar_length(J)J
    invokevirtual java/io/PrintStream/println(J)V

    lload_1
    lconst_1
    invokestatic MachineHostIO/text_scalar_at(JJ)J
    invokestatic MachineHostIO/print_text_value(J)V

    getstatic java/lang/System/out Ljava/io/PrintStream;
    invokevirtual java/io/PrintStream/println()V

    getstatic java/lang/System/out Ljava/io/PrintStream;
    lload_1
    ldc "z"
    invokestatic MachineHostIO/text_value(Ljava/lang/String;)J
    invokestatic MachineHostIO/text_scalar_compare(JJ)J
    invokevirtual java/io/PrintStream/println(J)V
    lload_1
    lconst_1
    ldc2_w 3
    invokestatic MachineHostIO/text_scalar_slice(JJJ)J
    invokestatic MachineHostIO/print_text_value(J)V
    return
.end method
