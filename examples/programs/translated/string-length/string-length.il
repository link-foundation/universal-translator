// Count the scalar values in a text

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
        .maxstack 1
        .locals init (int64 input)
        // @types _ text
        ldstr bytearray (61 00 3d d8 00 de 65 00 01 03)
        call int64 [MachineHostIO]MachineHostIO::text_value(string)
        stloc 0
        ldloc 0
        call int64 [MachineHostIO]MachineHostIO::text_scalar_length(int64)
        call void [System.Console]System.Console::Write(int64)
        call void [System.Console]System.Console::WriteLine()
        ldstr ""
        call int64 [MachineHostIO]MachineHostIO::text_value(string)
        call int64 [MachineHostIO]MachineHostIO::text_scalar_length(int64)
        call void [System.Console]System.Console::Write(int64)
        call void [System.Console]System.Console::WriteLine()
        ret
    }
}
