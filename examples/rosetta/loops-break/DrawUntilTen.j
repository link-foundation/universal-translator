.class public DrawUntilTen
.super java/lang/Object

.method public static main([Ljava/lang/String;)V
    .limit stack 5
    .limit locals 3
    .var 1 is chosen J
draw:
    lconst_1
    lconst_0
    lcmp
    ifeq finished
    ldc2_w 20
    invokestatic MachineHostIO/random_below(J)J
    lstore 1
    lload 1
    getstatic java/lang/System/out Ljava/io/PrintStream;
    dup_x2
    pop
    invokevirtual java/io/PrintStream/println(J)V
    lload 1
    ldc2_w 10
    lcmp
    ifne draw_again
    goto finished
draw_again:
    ldc2_w 20
    invokestatic MachineHostIO/random_below(J)J
    getstatic java/lang/System/out Ljava/io/PrintStream;
    dup_x2
    pop
    invokevirtual java/io/PrintStream/println(J)V
    goto draw
finished:
    return
.end method
