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
        .maxstack 3
        .locals init (int64 colors, int64[] keys, int64 index, int64 key)
        // @types _ _ array<text> _ text
        call int64 [MachineHostIO]MachineHostIO::map_create()
        stloc 0
        ldloc 0
        ldstr "red"
        call int64 [MachineHostIO]MachineHostIO::text_value(string)
        ldc.i8 3
        call int64 [MachineHostIO]MachineHostIO::map_set(int64, int64, int64)
        pop
        ldloc 0
        ldstr "blue"
        call int64 [MachineHostIO]MachineHostIO::text_value(string)
        ldc.i8 2
        call int64 [MachineHostIO]MachineHostIO::map_set(int64, int64, int64)
        pop
        ldloc 0
        ldstr "amber"
        call int64 [MachineHostIO]MachineHostIO::text_value(string)
        ldc.i8 1
        call int64 [MachineHostIO]MachineHostIO::map_set(int64, int64, int64)
        pop
        ldloc 0
        call int64[] [MachineHostIO]MachineHostIO::map_keys(int64)
        stloc 1
        ldc.i8 0
        stloc 2
      L1:
        ldloc 2
        ldloc 1
        ldlen
        conv.i8
        bge L2
        ldloc 1
        ldloc 2
        conv.ovf.i
        ldelem.i8
        stloc 3
        ldloc 3
        call void [MachineHostIO]MachineHostIO::print_text_value(int64)
        ldstr " "
        call void [System.Console]System.Console::Write(string)
        ldloc 0
        ldloc 3
        call int64 [MachineHostIO]MachineHostIO::map_get(int64, int64)
        call void [System.Console]System.Console::Write(int64)
        call void [System.Console]System.Console::WriteLine()
        ldloc 2
        ldc.i8 1
        add
        stloc 2
        br L1
      L2:
        ret
    }
}
