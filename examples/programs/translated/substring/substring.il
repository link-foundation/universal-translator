// Extract a range by scalar position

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
        .locals init (int64 input)
        // @types _ text
        ldstr bytearray (61 00 3d d8 00 de 65 00 01 03 7a 00)
        call int64 [MachineHostIO]MachineHostIO::text_value(string)
        stloc 0
        ldloc 0
        ldc.i8 1
        ldc.i8 4
        call int64 [MachineHostIO]MachineHostIO::text_scalar_slice(int64, int64, int64)
        call void [MachineHostIO]MachineHostIO::print_text_value(int64)
        call void [System.Console]System.Console::WriteLine()
        ldloc 0
        ldc.i8 -2
        ldc.i8 2
        call int64 [MachineHostIO]MachineHostIO::text_scalar_slice(int64, int64, int64)
        call void [MachineHostIO]MachineHostIO::print_text_value(int64)
        call void [System.Console]System.Console::WriteLine()
        ldloc 0
        ldc.i8 4
        ldc.i8 2
        call int64 [MachineHostIO]MachineHostIO::text_scalar_slice(int64, int64, int64)
        call void [MachineHostIO]MachineHostIO::print_text_value(int64)
        call void [System.Console]System.Console::WriteLine()
        ret
    }
}
