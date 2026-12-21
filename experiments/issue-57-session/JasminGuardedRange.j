.class public GuardedRange
.super java/lang/Object

.method public static main([Ljava/lang/String;)V
    .limit stack 4
    .limit locals 3
    .var 1 is n J
    lconst_0
    lstore 1
loop:
    lload 1
    ldc2_w 4
    lcmp
    ifge done
    lload 1
    lconst_0
    lcmp
    ifle advance
    lload 1
    ldc2_w 3
    lcmp
    ifge inner
    lload 1
    getstatic java/lang/System/out Ljava/io/PrintStream;
    dup_x2
    pop
    invokevirtual java/io/PrintStream/println(J)V
inner:
advance:
    lload 1
    lconst_1
    ladd
    lstore 1
    goto loop
done:
    return
.end method
