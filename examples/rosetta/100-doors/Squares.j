.class public Squares
.super java/lang/Object

.method public static main([Ljava/lang/String;)V
    .limit stack 5
    .limit locals 3
    .var 1 is root J
    ldc2_w 1
    lstore 1
guard:
    lload 1
    ldc2_w 10
    lcmp
    ifgt done
    lload 1
    lload 1
    lmul
    getstatic java/lang/System/out Ljava/io/PrintStream;
    dup_x2
    pop
    invokevirtual java/io/PrintStream/println(J)V
    lload 1
    ldc2_w 1
    ladd
    lstore 1
    goto guard
done:
    return
.end method
