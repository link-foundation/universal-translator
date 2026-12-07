.class public Triangle
.super java/lang/Object

.method public static main([Ljava/lang/String;)V
    .limit stack 4
    .limit locals 5
    .var 1 is length J
    .var 3 is position J
    ldc2_w 1
    lstore 1
row:
    lload 1
    ldc2_w 5
    lcmp
    ifgt done
    ldc2_w 1
    lstore 3
column:
    lload 3
    lload 1
    lcmp
    ifgt end_row
    getstatic java/lang/System/out Ljava/io/PrintStream;
    ldc "*"
    invokevirtual java/io/PrintStream/print(Ljava/lang/String;)V
    lload 3
    ldc2_w 1
    ladd
    lstore 3
    goto column
end_row:
    getstatic java/lang/System/out Ljava/io/PrintStream;
    invokevirtual java/io/PrintStream/println()V
    lload 1
    ldc2_w 1
    ladd
    lstore 1
    goto row
done:
    return
.end method
