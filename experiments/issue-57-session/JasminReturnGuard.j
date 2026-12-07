.class public Program
.super java/lang/Object

.method public static clamp(JJ)J
    .limit stack 4
    .limit locals 4
    .var 0 is value J
    .var 2 is maximum J
    lload 0
    lload 2
    lcmp
    ifle within_limit
    lload 2
    lreturn
within_limit:
    lload 0
    lreturn
.end method

.method public static main([Ljava/lang/String;)V
    .limit stack 4
    .limit locals 1
    ldc2_w 47
    ldc2_w 11
    invokestatic Program/clamp(JJ)J
    getstatic java/lang/System/out Ljava/io/PrintStream;
    dup_x2
    pop
    invokevirtual java/io/PrintStream/println(J)V
    return
.end method
