.class public Program
.super java/lang/Object

.method public static main([Ljava/lang/String;)V
    .limit stack 9
    .limit locals 3
    .var 1 is colors J
    invokestatic MachineHostIO/map_create()J
    lstore 1
    lload 1
    ldc "blue"
    invokestatic MachineHostIO/text_value(Ljava/lang/String;)J
    ldc2_w 2
    invokestatic MachineHostIO/map_set(JJJ)J
    pop2
    lload 1
    ldc "red"
    invokestatic MachineHostIO/text_value(Ljava/lang/String;)J
    ldc2_w 1
    invokestatic MachineHostIO/map_set(JJJ)J
    pop2
    lload 1
    ldc "blue"
    invokestatic MachineHostIO/text_value(Ljava/lang/String;)J
    ldc2_w 3
    invokestatic MachineHostIO/map_set(JJJ)J
    pop2
    lload 1
    invokestatic MachineHostIO/map_size(J)J
    getstatic java/lang/System/out Ljava/io/PrintStream;
    dup_x2
    pop
    invokevirtual java/io/PrintStream/print(J)V
    getstatic java/lang/System/out Ljava/io/PrintStream;
    invokevirtual java/io/PrintStream/println()V
    lload 1
    ldc "blue"
    invokestatic MachineHostIO/text_value(Ljava/lang/String;)J
    invokestatic MachineHostIO/map_get(JJ)J
    getstatic java/lang/System/out Ljava/io/PrintStream;
    dup_x2
    pop
    invokevirtual java/io/PrintStream/print(J)V
    getstatic java/lang/System/out Ljava/io/PrintStream;
    invokevirtual java/io/PrintStream/println()V
    return
.end method
