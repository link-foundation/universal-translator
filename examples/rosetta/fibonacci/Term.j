.class public Program
.super java/lang/Object

.method public static term(J)J
    .limit stack 8
    .limit locals 6
    .var 0 is remaining J
    .var 2 is older J
    .var 4 is newer J
    ldc2_w 0
    lstore 2
    ldc2_w 1
    lstore 4
guard:
    lload 0
    ldc2_w 1
    lcmp
    ifle done
    lload 2
    lload 4
    ladd
    lstore 2
    lload 4
    lload 2
    ladd
    lstore 4
    lload 0
    ldc2_w 2
    lsub
    lstore 0
    goto guard
done:
    lload 2
    lload 0
    lload 4
    lload 2
    lsub
    lmul
    ladd
    lreturn
.end method

.method public static main([Ljava/lang/String;)V
    .limit stack 5
    .limit locals 1
    ldc2_w 0
    invokestatic Program/term(J)J
    getstatic java/lang/System/out Ljava/io/PrintStream;
    dup_x2
    pop
    invokevirtual java/io/PrintStream/println(J)V
    ldc2_w 1
    invokestatic Program/term(J)J
    getstatic java/lang/System/out Ljava/io/PrintStream;
    dup_x2
    pop
    invokevirtual java/io/PrintStream/println(J)V
    ldc2_w 2
    invokestatic Program/term(J)J
    getstatic java/lang/System/out Ljava/io/PrintStream;
    dup_x2
    pop
    invokevirtual java/io/PrintStream/println(J)V
    ldc2_w 7
    invokestatic Program/term(J)J
    getstatic java/lang/System/out Ljava/io/PrintStream;
    dup_x2
    pop
    invokevirtual java/io/PrintStream/println(J)V
    ldc2_w 12
    invokestatic Program/term(J)J
    getstatic java/lang/System/out Ljava/io/PrintStream;
    dup_x2
    pop
    invokevirtual java/io/PrintStream/println(J)V
    ldc2_w 20
    invokestatic Program/term(J)J
    getstatic java/lang/System/out Ljava/io/PrintStream;
    dup_x2
    pop
    invokevirtual java/io/PrintStream/println(J)V
    ldc2_w 40
    invokestatic Program/term(J)J
    getstatic java/lang/System/out Ljava/io/PrintStream;
    dup_x2
    pop
    invokevirtual java/io/PrintStream/println(J)V
    return
.end method
