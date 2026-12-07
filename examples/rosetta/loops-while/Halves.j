.class public Halves
.super java/lang/Object

.method public static main([Ljava/lang/String;)V
    .limit stack 4
    .limit locals 3
    .var 1 is remaining J
    ldc2_w 1024
    lstore 1
test_remaining:
    lload 1
    ldc2_w 1
    lcmp
    iflt finished
    lload 1
    getstatic java/lang/System/out Ljava/io/PrintStream;
    dup_x2
    pop
    invokevirtual java/io/PrintStream/println(J)V
    lload 1
    ldc2_w 2
    ldiv
    lstore 1
    goto test_remaining
finished:
    return
.end method
