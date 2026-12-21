.class public Program
.super java/lang/Object

.method public static lengths(J)V
    .limit stack 6
    .limit locals 2
    .var 0 is sample J
    ; @types _ text
    lload 0
    invokestatic MachineHostIO/text_utf8_length(J)J
    lload 0
    invokestatic MachineHostIO/text_scalar_length(J)J
    getstatic java/lang/System/out Ljava/io/PrintStream;
    dup_x2
    pop
    invokevirtual java/io/PrintStream/println(J)V
    getstatic java/lang/System/out Ljava/io/PrintStream;
    dup_x2
    pop
    invokevirtual java/io/PrintStream/println(J)V
    return
.end method

.method public static main([Ljava/lang/String;)V
    .limit stack 2
    .limit locals 1
    ldc "m\u00f8\u00f8se"
    invokestatic MachineHostIO/text_value(Ljava/lang/String;)J
    invokestatic Program/lengths(J)V
    ldc "\ud835\udd18\ud835\udd2b\ud835\udd26\ud835\udd20\ud835\udd2c\ud835\udd21\ud835\udd22"
    invokestatic MachineHostIO/text_value(Ljava/lang/String;)J
    invokestatic Program/lengths(J)V
    ldc "J\u0332o\u0332s\u0332e\u0301\u0332"
    invokestatic MachineHostIO/text_value(Ljava/lang/String;)J
    invokestatic Program/lengths(J)V
    ldc ""
    invokestatic MachineHostIO/text_value(Ljava/lang/String;)J
    invokestatic Program/lengths(J)V
    return
.end method
