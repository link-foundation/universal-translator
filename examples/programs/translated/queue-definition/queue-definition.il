.assembly extern System.Runtime { .publickeytoken = (B0 3F 5F 7F 11 D5 0A 3A) .ver 4:0:0:0 }
.assembly extern System.Console { .publickeytoken = (B0 3F 5F 7F 11 D5 0A 3A) .ver 4:0:0:0 }
.assembly extern MachineHostIO { }
.assembly Program { }

.class public abstract sealed auto ansi Program
  extends [System.Runtime]System.Object
{
    .method public static void Main() cil managed
    {
        .entrypoint
        .maxstack 2
        .locals init (int64 queue)
        call int64 [MachineHostIO]MachineHostIO::queue_create()
        stloc 0
        ldloc 0
        ldc.i8 1
        call int64 [MachineHostIO]MachineHostIO::queue_enqueue(int64, int64)
        pop
        ldloc 0
        ldc.i8 2
        call int64 [MachineHostIO]MachineHostIO::queue_enqueue(int64, int64)
        pop
        ldloc 0
        call int64 [MachineHostIO]MachineHostIO::queue_peek(int64)
        call void [System.Console]System.Console::Write(int64)
        call void [System.Console]System.Console::WriteLine()
        ldloc 0
        call int64 [MachineHostIO]MachineHostIO::queue_dequeue(int64)
        call void [System.Console]System.Console::Write(int64)
        call void [System.Console]System.Console::WriteLine()
        ldloc 0
        call int64 [MachineHostIO]MachineHostIO::queue_dequeue(int64)
        call void [System.Console]System.Console::Write(int64)
        call void [System.Console]System.Console::WriteLine()
        ldloc 0
        call int64 [MachineHostIO]MachineHostIO::queue_size(int64)
        call void [System.Console]System.Console::Write(int64)
        call void [System.Console]System.Console::WriteLine()
        ret
    }
}
