.class public Progressions
.super java/lang/Object

.method public static main([Ljava/lang/String;)V
    .limit stack 4
    .limit locals 3
    .var 1 is course J
    ldc2_w -4
    lstore 1
cross_zero:
    lload 1
    ldc2_w 7
    lcmp
    ifgt multiples_start
    getstatic java/lang/System/out Ljava/io/PrintStream;
    lload 1
    invokevirtual java/io/PrintStream/println(J)V
    lload 1
    ldc2_w 3
    ladd
    lstore 1
    goto cross_zero
multiples_start:
    ldc2_w 0
    lstore 1
multiples:
    lload 1
    ldc2_w 10
    lcmp
    ifgt done
    getstatic java/lang/System/out Ljava/io/PrintStream;
    lload 1
    invokevirtual java/io/PrintStream/println(J)V
    lload 1
    ldc2_w 5
    ladd
    lstore 1
    goto multiples
done:
    return
.end method
