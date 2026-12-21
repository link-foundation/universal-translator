; Count non-overlapping occurrences of a substring

.class public Program
.super java/lang/Object

.method public static occurrences(JJ)J
    .limit stack 11
    .limit locals 12
    .var 0 is haystack J
    .var 2 is needle J
    .var 4 is width J
    .var 6 is count J
    .var 8 is index J
    .var 10 is size J
    ; @types _ text text _ _ _ _
    lload 2
    invokestatic MachineHostIO/text_scalar_length(J)J
    lstore 4
    lload 4
    ldc2_w 0
    lcmp
    ifne L1
    ldc2_w 0
    lreturn
    goto L2
L1:
L2:
    ldc2_w 0
    lstore 6
    ldc2_w 0
    lstore 8
    lload 0
    invokestatic MachineHostIO/text_scalar_length(J)J
    lstore 10
L3:
    lload 8
    lload 4
    ladd
    lload 10
    lcmp
    ifgt L4
    lload 0
    lload 8
    lload 8
    lload 4
    ladd
    invokestatic MachineHostIO/text_scalar_slice(JJJ)J
    lload 2
    lcmp
    ifne L5
    lload 6
    ldc2_w 1
    ladd
    lstore 6
    lload 8
    lload 4
    ladd
    lstore 8
    goto L6
L5:
    lload 8
    ldc2_w 1
    ladd
    lstore 8
L6:
    goto L3
L4:
    lload 6
    lreturn
.end method

.method public static main([Ljava/lang/String;)V
    .limit stack 7
    .limit locals 1
    ldc "\ud83d\ude00a\ud83d\ude00a\ud83d\ude00"
    invokestatic MachineHostIO/text_value(Ljava/lang/String;)J
    ldc "\ud83d\ude00a"
    invokestatic MachineHostIO/text_value(Ljava/lang/String;)J
    invokestatic Program/occurrences(JJ)J
    getstatic java/lang/System/out Ljava/io/PrintStream;
    dup_x2
    pop
    invokevirtual java/io/PrintStream/print(J)V
    getstatic java/lang/System/out Ljava/io/PrintStream;
    invokevirtual java/io/PrintStream/println()V
    ldc "aaaaa"
    invokestatic MachineHostIO/text_value(Ljava/lang/String;)J
    ldc "aa"
    invokestatic MachineHostIO/text_value(Ljava/lang/String;)J
    invokestatic Program/occurrences(JJ)J
    getstatic java/lang/System/out Ljava/io/PrintStream;
    dup_x2
    pop
    invokevirtual java/io/PrintStream/print(J)V
    getstatic java/lang/System/out Ljava/io/PrintStream;
    invokevirtual java/io/PrintStream/println()V
    ldc "\ud83d\ude00"
    invokestatic MachineHostIO/text_value(Ljava/lang/String;)J
    ldc ""
    invokestatic MachineHostIO/text_value(Ljava/lang/String;)J
    invokestatic Program/occurrences(JJ)J
    getstatic java/lang/System/out Ljava/io/PrintStream;
    dup_x2
    pop
    invokevirtual java/io/PrintStream/print(J)V
    getstatic java/lang/System/out Ljava/io/PrintStream;
    invokevirtual java/io/PrintStream/println()V
    return
.end method
