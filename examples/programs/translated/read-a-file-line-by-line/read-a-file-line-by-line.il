// Print each line of a UTF-8 file.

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
        .locals init (int64[] lines, int64 index, int64 line)
        // @types _ array<text> _ text
        ldstr "input.txt"
        call int64 [MachineHostIO]MachineHostIO::text_value(string)
        call int64[] [MachineHostIO]MachineHostIO::read_file_lines(int64)
        stloc 0
        ldc.i8 0
        stloc 1
      L1:
        ldloc 1
        ldloc 0
        ldlen
        conv.i8
        bge L2
        ldloc 0
        ldloc 1
        conv.ovf.i
        ldelem.i8
        stloc 2
        ldloc 2
        call void [MachineHostIO]MachineHostIO::print_text_value(int64)
        call void [System.Console]System.Console::WriteLine()
        ldloc 1
        ldc.i8 1
        add
        stloc 1
        br L1
      L2:
        ret
    }
}
