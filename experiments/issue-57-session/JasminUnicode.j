.class public examples/JasminUnicode
.super java/lang/Object

.method public static main([Ljava/lang/String;)V
    .limit stack 2
    .limit locals 1
    getstatic java/lang/System/out Ljava/io/PrintStream;
    ldc_w "caf\u00E9 \uD83C\uDF0D"
    invokevirtual java/io/PrintStream/println(Ljava/lang/String;)V
    return
.end method
