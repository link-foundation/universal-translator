.assembly extern System.Runtime { .publickeytoken = (B0 3F 5F 7F 11 D5 0A 3A) .ver 4:0:0:0 }
.assembly extern System.Console { .publickeytoken = (B0 3F 5F 7F 11 D5 0A 3A) .ver 4:0:0:0 }
.assembly extern MachineHostIO { }
.assembly Program { }

.class public abstract sealed auto ansi Program
  extends [System.Runtime]System.Object
{
    .method public static int64 ut_worker_dispatch(int64 ut_worker_tag) cil managed
    {
        .maxstack 2
        ldarg 0
        ldc.i8 0
        bne.un L1
        call int64 Program::Count()
        ret
        br L2
      L1:
      L2:
        ldarg 0
        ldc.i8 1
        bne.un L3
        call int64 Program::Double()
        ret
        br L4
      L3:
      L4:
        ldc.i8 0
        ret
    }

    .method public static int64 Count() cil managed
    {
        .maxstack 2
        ldc.i8 6
        ldc.i8 7
        mul
        ret
    }

    .method public static int64 Double() cil managed
    {
        .maxstack 2
        ldc.i8 2
        ldc.i8 11
        mul
        ret
    }

    .method public static int64 StartCount() cil managed
    {
        .maxstack 1
        ldc.i8 0
        call int64 [MachineHostIO]MachineHostIO::thread_start(int64)
        ret
    }

    .method public static int64 Collect(int64 worker) cil managed
    {
        .maxstack 1
        ldarg 0
        call int64 [MachineHostIO]MachineHostIO::thread_join(int64)
        ret
    }

    .method public static void Main() cil managed
    {
        .entrypoint
        .maxstack 1
        .locals init (int64 first, int64 second)
        call int64 Program::StartCount()
        stloc 0
        ldc.i8 1
        call int64 [MachineHostIO]MachineHostIO::thread_start(int64)
        stloc 1
        ldloc 0
        call int64 Program::Collect(int64)
        call void [System.Console]System.Console::Write(int64)
        call void [System.Console]System.Console::WriteLine()
        ldloc 1
        call int64 [MachineHostIO]MachineHostIO::thread_join(int64)
        call void [System.Console]System.Console::Write(int64)
        call void [System.Console]System.Console::WriteLine()
        ret
    }
}
