.class public Program
.super java/lang/Object

.method public static productTo(J)J
    .limit stack 4
    .limit locals 6
    .var 0 is bound J
    .var 2 is factor J
    .var 4 is product J
    ldc2_w 2
    lstore 2
    ldc2_w 1
    lstore 4
guard:
    lload 2
    lload 0
    lcmp
    ifgt done
    lload 4
    lload 2
    lmul
    lstore 4
    lload 2
    ldc2_w 1
    ladd
    lstore 2
    goto guard
done:
    lload 4
    lreturn
.end method

.method public static main([Ljava/lang/String;)V
    .limit stack 5
    .limit locals 1
    ldc2_w 0
    invokestatic Program/productTo(J)J
    getstatic java/lang/System/out Ljava/io/PrintStream;
    dup_x2
    pop
    invokevirtual java/io/PrintStream/println(J)V
    ldc2_w 1
    invokestatic Program/productTo(J)J
    getstatic java/lang/System/out Ljava/io/PrintStream;
    dup_x2
    pop
    invokevirtual java/io/PrintStream/println(J)V
    ldc2_w 5
    invokestatic Program/productTo(J)J
    getstatic java/lang/System/out Ljava/io/PrintStream;
    dup_x2
    pop
    invokevirtual java/io/PrintStream/println(J)V
    ldc2_w 10
    invokestatic Program/productTo(J)J
    getstatic java/lang/System/out Ljava/io/PrintStream;
    dup_x2
    pop
    invokevirtual java/io/PrintStream/println(J)V
    return
.end method
