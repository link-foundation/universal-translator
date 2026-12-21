; Check if a text reads the same in both directions

.class public Program
.super java/lang/Object

.method public static palindrome(J)J
    .limit stack 9
    .limit locals 10
    .var 0 is input J
    .var 2 is size J
    .var 4 is index J
    .var 6 is first J
    .var 8 is last J
    ; @types text text _ _ text text
    lload 0
    invokestatic MachineHostIO/text_scalar_length(J)J
    lstore 2
    ldc2_w 0
    lstore 4
L1:
    lload 4
    lload 2
    lcmp
    ifge L2
    lload 0
    lload 4
    invokestatic MachineHostIO/text_scalar_at(JJ)J
    lstore 6
    lload 0
    lload 2
    lload 4
    lsub
    ldc2_w 1
    lsub
    invokestatic MachineHostIO/text_scalar_at(JJ)J
    lstore 8
    lload 6
    lload 8
    lcmp
    ifeq L3
    ldc "no"
    invokestatic MachineHostIO/text_value(Ljava/lang/String;)J
    lreturn
    goto L4
L3:
L4:
    lload 4
    ldc2_w 1
    ladd
    lstore 4
    goto L1
L2:
    ldc "yes"
    invokestatic MachineHostIO/text_value(Ljava/lang/String;)J
    lreturn
.end method

.method public static main([Ljava/lang/String;)V
    .limit stack 5
    .limit locals 1
    ldc "\ud83d\ude00a\ud83d\ude00"
    invokestatic MachineHostIO/text_value(Ljava/lang/String;)J
    invokestatic Program/palindrome(J)J
    invokestatic MachineHostIO/print_text_value(J)V
    getstatic java/lang/System/out Ljava/io/PrintStream;
    invokevirtual java/io/PrintStream/println()V
    ldc "\ud83d\ude00ab"
    invokestatic MachineHostIO/text_value(Ljava/lang/String;)J
    invokestatic Program/palindrome(J)J
    invokestatic MachineHostIO/print_text_value(J)V
    getstatic java/lang/System/out Ljava/io/PrintStream;
    invokevirtual java/io/PrintStream/println()V
    ldc ""
    invokestatic MachineHostIO/text_value(Ljava/lang/String;)J
    invokestatic Program/palindrome(J)J
    invokestatic MachineHostIO/print_text_value(J)V
    getstatic java/lang/System/out Ljava/io/PrintStream;
    invokevirtual java/io/PrintStream/println()V
    return
.end method
