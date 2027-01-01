.class public Program
.super java/lang/Object

.method public static main([Ljava/lang/String;)V
    .limit stack 4
    .limit locals 1
    lconst_1
    lconst_0
    lcmp
    ifle done
    ldc "folder"
    invokestatic MachineHostIO/text_value(Ljava/lang/String;)J
    invokestatic MachineHostIO/make_directory(J)J
    pop2
done:
    return
.end method
