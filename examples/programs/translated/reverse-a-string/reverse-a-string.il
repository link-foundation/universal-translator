// Reverse the scalar values in a text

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
        .locals init (int64 input, int64 reversed, int64[] characters, int64 index, int64 scalar)
        // @types _ text text array<text> _ text
        ldstr bytearray (61 00 3d d8 00 de 65 00 01 03)
        call int64 [MachineHostIO]MachineHostIO::text_value(string)
        stloc 0
        ldstr ""
        call int64 [MachineHostIO]MachineHostIO::text_value(string)
        stloc 1
        ldloc 0
        call int64[] [MachineHostIO]MachineHostIO::text_scalar_characters(int64)
        stloc 2
        ldc.i8 0
        stloc 3
      L1:
        ldloc 3
        ldloc 2
        ldlen
        conv.i8
        bge L2
        ldloc 2
        ldloc 3
        conv.ovf.i
        ldelem.i8
        stloc 4
        ldloc 4
        ldloc 1
        call int64 [MachineHostIO]MachineHostIO::join_text(int64, int64)
        stloc 1
        ldloc 3
        ldc.i8 1
        add
        stloc 3
        br L1
      L2:
        ldloc 1
        call void [MachineHostIO]MachineHostIO::print_text_value(int64)
        call void [System.Console]System.Console::WriteLine()
        ret
    }
}
