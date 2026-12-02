; Copy the entire input file to a new file without changing its bytes.

.class public Program
.super java/lang/Object

.method public static main([Ljava/lang/String;)V
    .limit stack 7
    .limit locals 3
    .var 1 is contents J
    ; @types _ text
    ldc "input.txt"
    invokestatic MachineHostIO/text_value(Ljava/lang/String;)J
    invokestatic MachineHostIO/read_file(J)J
    lstore 1
    ldc "output.txt"
    invokestatic MachineHostIO/text_value(Ljava/lang/String;)J
    lload 1
    invokestatic MachineHostIO/write_file(JJ)J
    pop2
    return
.end method
