.class public Program
.super java/lang/Object

.method public static openListener()J
    .limit stack 7
    .limit locals 0
    ldc "127.0.0.1"
    invokestatic MachineHostIO/text_value(Ljava/lang/String;)J
    ldc2_w 0
    invokestatic MachineHostIO/tcp_listen(JJ)J
    lreturn
.end method

.method public static receiveMessage(JJ)J
    .limit stack 7
    .limit locals 4
    .var 0 is stream J
    .var 2 is byteCount J
    ; @types text _ _
    lload 0
    lload 2
    invokestatic MachineHostIO/tcp_receive(JJ)J
    lreturn
.end method

.method public static receiveRequest(J)J
    .limit stack 7
    .limit locals 2
    .var 0 is stream J
    ; @types text _
    lload 0
    ldc2_w 3
    invokestatic Program/receiveMessage(JJ)J
    lreturn
.end method

.method public static disconnect(J)V
    .limit stack 5
    .limit locals 2
    .var 0 is stream J
    lload 0
    invokestatic MachineHostIO/tcp_close(J)J
    pop2
    return
.end method

.method public static main([Ljava/lang/String;)V
    .limit stack 7
    .limit locals 9
    .var 1 is listener J
    .var 3 is port J
    .var 5 is client J
    .var 7 is server J
    invokestatic Program/openListener()J
    lstore 1
    lload 1
    invokestatic MachineHostIO/tcp_local_port(J)J
    lstore 3
    ldc "127.0.0.1"
    invokestatic MachineHostIO/text_value(Ljava/lang/String;)J
    lload 3
    invokestatic MachineHostIO/tcp_connect(JJ)J
    lstore 5
    lload 1
    invokestatic MachineHostIO/tcp_accept(J)J
    lstore 7
    lload 5
    ldc "h\u00e9"
    invokestatic MachineHostIO/text_value(Ljava/lang/String;)J
    invokestatic MachineHostIO/tcp_send(JJ)J
    pop2
    lload 7
    invokestatic Program/receiveRequest(J)J
    invokestatic MachineHostIO/print_text_value(J)V
    getstatic java/lang/System/out Ljava/io/PrintStream;
    invokevirtual java/io/PrintStream/println()V
    lload 7
    ldc "okay"
    invokestatic MachineHostIO/text_value(Ljava/lang/String;)J
    invokestatic MachineHostIO/tcp_send(JJ)J
    pop2
    lload 5
    ldc2_w 4
    invokestatic MachineHostIO/tcp_receive(JJ)J
    invokestatic MachineHostIO/print_text_value(J)V
    getstatic java/lang/System/out Ljava/io/PrintStream;
    invokevirtual java/io/PrintStream/println()V
    lload 7
    invokestatic Program/disconnect(J)V
    lload 5
    invokestatic MachineHostIO/tcp_close(J)J
    pop2
    lload 1
    invokestatic MachineHostIO/tcp_close(J)J
    pop2
    return
.end method
