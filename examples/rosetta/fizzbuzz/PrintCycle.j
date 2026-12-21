.class public Program
.super java/lang/Object

.method public static printValue(J)V
    .limit stack 6
    .limit locals 2
    .var 0 is value J
    lload 0
    ldc2_w 5
    lrem
    ldc2_w 0
    lcmp
    ifne ordinary
    lload 0
    ldc2_w 3
    lrem
    ldc2_w 0
    lcmp
    ifne buzz
    getstatic java/lang/System/out Ljava/io/PrintStream;
    ldc "FizzBuzz"
    invokevirtual java/io/PrintStream/println(Ljava/lang/String;)V
    goto finishFive
buzz:
    getstatic java/lang/System/out Ljava/io/PrintStream;
    ldc "Buzz"
    invokevirtual java/io/PrintStream/println(Ljava/lang/String;)V
finishFive:
    goto finish
ordinary:
    lload 0
    ldc2_w 3
    lrem
    ldc2_w 0
    lcmp
    ifne digits
    getstatic java/lang/System/out Ljava/io/PrintStream;
    ldc "Fizz"
    invokevirtual java/io/PrintStream/println(Ljava/lang/String;)V
    goto finishOrdinary
digits:
    lload 0
    getstatic java/lang/System/out Ljava/io/PrintStream;
    dup_x2
    pop
    invokevirtual java/io/PrintStream/println(J)V
finishOrdinary:
finish:
    return
.end method

.method public static main([Ljava/lang/String;)V
    .limit stack 4
    .limit locals 3
    .var 1 is value J
    ldc2_w 1
    lstore 1
again:
    lload 1
    ldc2_w 100
    lcmp
    ifgt complete
    lload 1
    invokestatic Program/printValue(J)V
    lload 1
    ldc2_w 1
    ladd
    lstore 1
    goto again
complete:
    return
.end method
