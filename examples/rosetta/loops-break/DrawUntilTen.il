.assembly extern System.Runtime { .publickeytoken = (B0 3F 5F 7F 11 D5 0A 3A) .ver 4:0:0:0 }
.assembly extern System.Console { .publickeytoken = (B0 3F 5F 7F 11 D5 0A 3A) .ver 4:0:0:0 }
.assembly extern MachineHostIO {}
.assembly DrawUntilTen {}

.class public abstract sealed auto ansi DrawUntilTen extends [System.Runtime]System.Object
{
    .method public static void Main() cil managed
    {
        .entrypoint
        .maxstack 2
        .locals init (int64 'sample')
      DrawAgain:
        ldc.i8 1
        ldc.i8 0
        beq Finished
        ldc.i8 20
        call int64 [MachineHostIO]MachineHostIO::random_below(int64)
        stloc 0
        ldloc 0
        call void [System.Console]System.Console::Write(int64)
        call void [System.Console]System.Console::WriteLine()
        ldloc 0
        ldc.i8 10
        bne.un ReportAgain
        br Finished
      ReportAgain:
        ldc.i8 20
        call int64 [MachineHostIO]MachineHostIO::random_below(int64)
        call void [System.Console]System.Console::Write(int64)
        call void [System.Console]System.Console::WriteLine()
        br DrawAgain
      Finished:
        ret
    }
}
