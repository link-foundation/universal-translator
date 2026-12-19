.class public PalindromeScan
.super java/lang/Object

.method public static main([Ljava/lang/String;)V
    .limit stack 8
    .limit locals 9
    .var 1 is line J
    .var 3 is length J
    .var 5 is offset_ J
    .var 7 is differences J
    ; @types void text _ _ _
    invokestatic MachineHostIO/read_line()J
    lstore 1
    lload 1
    invokestatic MachineHostIO/text_scalar_length(J)J
    lstore 3
    lconst_0
    lstore 5
    lconst_0
    lstore 7
Check:
    lload 5
    lload 3
    lcmp
    ifge Report
    lload 1
    lload 5
    invokestatic MachineHostIO/text_scalar_at(JJ)J
    lload 1
    lload 3
    lload 5
    lsub
    lconst_1
    lsub
    invokestatic MachineHostIO/text_scalar_at(JJ)J
    invokestatic MachineHostIO/text_scalar_compare(JJ)J
    lconst_0
    lcmp
    ifne Difference
    goto Advance
Difference:
    lload 7
    lconst_1
    ladd
    lstore 7
Advance:
    lload 5
    lconst_1
    ladd
    lstore 5
    goto Check
Report:
    lload 7
    lconst_0
    lcmp
    ifne Mismatch
    getstatic java/lang/System/out Ljava/io/PrintStream;
    ldc "yes"
    invokevirtual java/io/PrintStream/println(Ljava/lang/String;)V
    goto Stop
Mismatch:
    getstatic java/lang/System/out Ljava/io/PrintStream;
    ldc "no"
    invokevirtual java/io/PrintStream/println(Ljava/lang/String;)V
Stop:
    return
.end method
