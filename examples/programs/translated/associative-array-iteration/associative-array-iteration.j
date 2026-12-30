.class public Program
.super java/lang/Object

.method public static main([Ljava/lang/String;)V
    .limit stack 9
    .limit locals 9
    .var 1 is colors J
    .var 3 is keys [J
    .var 5 is index J
    .var 7 is key J
    ; @types _ _ array<text> _ text
    invokestatic MachineHostIO/map_create()J
    lstore 1
    lload 1
    ldc "red"
    invokestatic MachineHostIO/text_value(Ljava/lang/String;)J
    ldc2_w 3
    invokestatic MachineHostIO/map_set(JJJ)J
    pop2
    lload 1
    ldc "blue"
    invokestatic MachineHostIO/text_value(Ljava/lang/String;)J
    ldc2_w 2
    invokestatic MachineHostIO/map_set(JJJ)J
    pop2
    lload 1
    ldc "amber"
    invokestatic MachineHostIO/text_value(Ljava/lang/String;)J
    ldc2_w 1
    invokestatic MachineHostIO/map_set(JJJ)J
    pop2
    lload 1
    invokestatic MachineHostIO/map_keys(J)[J
    astore 3
    ldc2_w 0
    lstore 5
L1:
    lload 5
    aload 3
    arraylength
    i2l
    lcmp
    ifge L2
    aload 3
    lload 5
    l2i
    laload
    lstore 7
    lload 7
    invokestatic MachineHostIO/print_text_value(J)V
    getstatic java/lang/System/out Ljava/io/PrintStream;
    ldc " "
    invokevirtual java/io/PrintStream/print(Ljava/lang/String;)V
    lload 1
    lload 7
    invokestatic MachineHostIO/map_get(JJ)J
    getstatic java/lang/System/out Ljava/io/PrintStream;
    dup_x2
    pop
    invokevirtual java/io/PrintStream/print(J)V
    getstatic java/lang/System/out Ljava/io/PrintStream;
    invokevirtual java/io/PrintStream/println()V
    lload 5
    ldc2_w 1
    ladd
    lstore 5
    goto L1
L2:
    return
.end method
