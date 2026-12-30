.class public Program
.super java/lang/Object

.method public static ut_worker_dispatch(J)J
    .limit stack 7
    .limit locals 2
    .var 0 is ut_worker_tag J
    lload 0
    ldc2_w 0
    lcmp
    ifne L1
    invokestatic Program/count()J
    lreturn
    goto L2
L1:
L2:
    lload 0
    ldc2_w 1
    lcmp
    ifne L3
    invokestatic Program/double()J
    lreturn
    goto L4
L3:
L4:
    ldc2_w 0
    lreturn
.end method

.method public static count()J
    .limit stack 7
    .limit locals 0
    ldc2_w 6
    ldc2_w 7
    lmul
    lreturn
.end method

.method public static double()J
    .limit stack 7
    .limit locals 0
    ldc2_w 2
    ldc2_w 11
    lmul
    lreturn
.end method

.method public static startCount()J
    .limit stack 5
    .limit locals 0
    ldc2_w 0
    invokestatic MachineHostIO/thread_start(J)J
    lreturn
.end method

.method public static collect(J)J
    .limit stack 5
    .limit locals 2
    .var 0 is worker J
    lload 0
    invokestatic MachineHostIO/thread_join(J)J
    lreturn
.end method

.method public static main([Ljava/lang/String;)V
    .limit stack 5
    .limit locals 5
    .var 1 is first J
    .var 3 is second J
    invokestatic Program/startCount()J
    lstore 1
    ldc2_w 1
    invokestatic MachineHostIO/thread_start(J)J
    lstore 3
    lload 1
    invokestatic Program/collect(J)J
    getstatic java/lang/System/out Ljava/io/PrintStream;
    dup_x2
    pop
    invokevirtual java/io/PrintStream/print(J)V
    getstatic java/lang/System/out Ljava/io/PrintStream;
    invokevirtual java/io/PrintStream/println()V
    lload 3
    invokestatic MachineHostIO/thread_join(J)J
    getstatic java/lang/System/out Ljava/io/PrintStream;
    dup_x2
    pop
    invokevirtual java/io/PrintStream/print(J)V
    getstatic java/lang/System/out Ljava/io/PrintStream;
    invokevirtual java/io/PrintStream/println()V
    return
.end method
