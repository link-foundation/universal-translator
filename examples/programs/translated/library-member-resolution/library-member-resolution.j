.class public Program
.super java/lang/Object

.method public static main([Ljava/lang/String;)V
    .limit stack 11
    .limit locals 7
    .var 1 is signedValue J
    .var 3 is items [J
    .var 5 is text J
    ; @types _ _ _ text
    ; Find an absolute value and count the elements of an array and a string.
    ldc2_w -4
    lstore 1
    ldc2_w 3
    ldc2_w 0
    invokestatic Program/newArray(JJ)[J
    dup
    ldc2_w 0
    l2i
    ldc2_w 1
    lastore
    dup
    ldc2_w 1
    l2i
    ldc2_w 2
    lastore
    dup
    ldc2_w 2
    l2i
    ldc2_w 3
    lastore
    astore 3
    ldc "a\ud83d\ude00"
    invokestatic MachineHostIO/text_value(Ljava/lang/String;)J
    lstore 5
    lload 1
    invokestatic MachineHostIO/absolute_integer(J)J
    getstatic java/lang/System/out Ljava/io/PrintStream;
    dup_x2
    pop
    invokevirtual java/io/PrintStream/print(J)V
    getstatic java/lang/System/out Ljava/io/PrintStream;
    invokevirtual java/io/PrintStream/println()V
    aload 3
    arraylength
    i2l
    getstatic java/lang/System/out Ljava/io/PrintStream;
    dup_x2
    pop
    invokevirtual java/io/PrintStream/print(J)V
    getstatic java/lang/System/out Ljava/io/PrintStream;
    invokevirtual java/io/PrintStream/println()V
    lload 5
    invokestatic MachineHostIO/text_utf16_length(J)J
    getstatic java/lang/System/out Ljava/io/PrintStream;
    dup_x2
    pop
    invokevirtual java/io/PrintStream/print(J)V
    getstatic java/lang/System/out Ljava/io/PrintStream;
    invokevirtual java/io/PrintStream/println()V
    return
.end method

.method private static newArray(JJ)[J
    .limit stack 5
    .limit locals 4
    lload 0
    l2i
    newarray long
    dup
    lload 2
    invokestatic java/util/Arrays/fill([JJ)V
    areturn
.end method
