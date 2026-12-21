.class public Main
.super java/lang/Object

.method public static main([Ljava/lang/String;)V
    .limit stack 2
    .limit locals 1
    getstatic java/lang/System/err Ljava/io/PrintStream;
    ldc "Goodbye, World!"
    invokevirtual java/io/PrintStream/println(Ljava/lang/String;)V
    return
.end method
