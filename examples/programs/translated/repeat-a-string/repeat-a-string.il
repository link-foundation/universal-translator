.assembly extern System.Runtime { .publickeytoken = (B0 3F 5F 7F 11 D5 0A 3A) .ver 4:0:0:0 }
.assembly extern System.Console { .publickeytoken = (B0 3F 5F 7F 11 D5 0A 3A) .ver 4:0:0:0 }
.assembly extern MachineHostIO { }
.assembly Program { }

.class public abstract sealed auto ansi Program
  extends [System.Runtime]System.Object
{
    // Repeat a text a given number of times
    .method public static int64 Repeat(int64 text, int64 count) cil managed
    {
        .maxstack 2
        .locals init (int64 result, int64 index)
        // @types text text _ text _
        ldstr ""
        call int64 [MachineHostIO]MachineHostIO::text_value(string)
        stloc 0
        ldc.i8 0
        stloc 1
      L1:
        ldloc 1
        ldarg 1
        bge L2
        ldloc 0
        ldarg 0
        call int64 [MachineHostIO]MachineHostIO::join_text(int64, int64)
        stloc 0
        ldloc 1
        ldc.i8 1
        add
        stloc 1
        br L1
      L2:
        ldloc 0
        ret
    }

    .method public static void Main() cil managed
    {
        .entrypoint
        .maxstack 2
        ldstr "ha"
        call int64 [MachineHostIO]MachineHostIO::text_value(string)
        ldc.i8 5
        call int64 Program::Repeat(int64, int64)
        call void [MachineHostIO]MachineHostIO::print_text_value(int64)
        call void [System.Console]System.Console::WriteLine()
        ldstr "*"
        call int64 [MachineHostIO]MachineHostIO::text_value(string)
        ldc.i8 3
        call int64 Program::Repeat(int64, int64)
        call void [MachineHostIO]MachineHostIO::print_text_value(int64)
        call void [System.Console]System.Console::WriteLine()
        ret
    }
}
