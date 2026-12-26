.assembly extern System.Runtime { .publickeytoken = (B0 3F 5F 7F 11 D5 0A 3A) .ver 4:0:0:0 }
.assembly extern System.Console { .publickeytoken = (B0 3F 5F 7F 11 D5 0A 3A) .ver 4:0:0:0 }
.assembly extern MachineHostIO { }
.assembly Program { }

.class public abstract sealed auto ansi Program
  extends [System.Runtime]System.Object
{
    .method public static int64 OpenListener() cil managed
    {
        .maxstack 2
        ldstr "127.0.0.1"
        call int64 [MachineHostIO]MachineHostIO::text_value(string)
        ldc.i8 0
        call int64 [MachineHostIO]MachineHostIO::tcp_listen(int64, int64)
        ret
    }

    .method public static int64 ReceiveMessage(int64 'stream', int64 byteCount) cil managed
    {
        .maxstack 2
        // @types text _ _
        ldarg 0
        ldarg 1
        call int64 [MachineHostIO]MachineHostIO::tcp_receive(int64, int64)
        ret
    }

    .method public static int64 ReceiveRequest(int64 'stream') cil managed
    {
        .maxstack 2
        // @types text _
        ldarg 0
        ldc.i8 3
        call int64 Program::ReceiveMessage(int64, int64)
        ret
    }

    .method public static void Disconnect(int64 'stream') cil managed
    {
        .maxstack 1
        ldarg 0
        call int64 [MachineHostIO]MachineHostIO::tcp_close(int64)
        pop
        ret
    }

    .method public static void Main() cil managed
    {
        .entrypoint
        .maxstack 2
        .locals init (int64 listener, int64 port, int64 client, int64 server)
        call int64 Program::OpenListener()
        stloc 0
        ldloc 0
        call int64 [MachineHostIO]MachineHostIO::tcp_local_port(int64)
        stloc 1
        ldstr "127.0.0.1"
        call int64 [MachineHostIO]MachineHostIO::text_value(string)
        ldloc 1
        call int64 [MachineHostIO]MachineHostIO::tcp_connect(int64, int64)
        stloc 2
        ldloc 0
        call int64 [MachineHostIO]MachineHostIO::tcp_accept(int64)
        stloc 3
        ldloc 2
        ldstr bytearray (68 00 e9 00)
        call int64 [MachineHostIO]MachineHostIO::text_value(string)
        call int64 [MachineHostIO]MachineHostIO::tcp_send(int64, int64)
        pop
        ldloc 3
        call int64 Program::ReceiveRequest(int64)
        call void [MachineHostIO]MachineHostIO::print_text_value(int64)
        call void [System.Console]System.Console::WriteLine()
        ldloc 3
        ldstr "okay"
        call int64 [MachineHostIO]MachineHostIO::text_value(string)
        call int64 [MachineHostIO]MachineHostIO::tcp_send(int64, int64)
        pop
        ldloc 2
        ldc.i8 4
        call int64 [MachineHostIO]MachineHostIO::tcp_receive(int64, int64)
        call void [MachineHostIO]MachineHostIO::print_text_value(int64)
        call void [System.Console]System.Console::WriteLine()
        ldloc 3
        call void Program::Disconnect(int64)
        ldloc 2
        call int64 [MachineHostIO]MachineHostIO::tcp_close(int64)
        pop
        ldloc 0
        call int64 [MachineHostIO]MachineHostIO::tcp_close(int64)
        pop
        ret
    }
}
