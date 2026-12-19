// Compare texts in Unicode scalar order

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
        ldstr bytearray (3d d8 00 de)
        call int64 [MachineHostIO]MachineHostIO::text_value(string)
        ldstr bytearray (00 e0)
        call int64 [MachineHostIO]MachineHostIO::text_value(string)
        call int64 [MachineHostIO]MachineHostIO::text_scalar_compare(int64, int64)
        call void [System.Console]System.Console::Write(int64)
        call void [System.Console]System.Console::WriteLine()
        ldstr "cat"
        call int64 [MachineHostIO]MachineHostIO::text_value(string)
        ldstr "catalog"
        call int64 [MachineHostIO]MachineHostIO::text_value(string)
        call int64 [MachineHostIO]MachineHostIO::text_scalar_compare(int64, int64)
        call void [System.Console]System.Console::Write(int64)
        call void [System.Console]System.Console::WriteLine()
        ldstr bytearray (63 00 61 00 66 00 e9 00)
        call int64 [MachineHostIO]MachineHostIO::text_value(string)
        ldstr bytearray (63 00 61 00 66 00 e9 00)
        call int64 [MachineHostIO]MachineHostIO::text_value(string)
        call int64 [MachineHostIO]MachineHostIO::text_scalar_compare(int64, int64)
        call void [System.Console]System.Console::Write(int64)
        call void [System.Console]System.Console::WriteLine()
        ldstr bytearray (e9 00)
        call int64 [MachineHostIO]MachineHostIO::text_value(string)
        ldstr bytearray (65 00 01 03)
        call int64 [MachineHostIO]MachineHostIO::text_value(string)
        call int64 [MachineHostIO]MachineHostIO::text_scalar_compare(int64, int64)
        call void [System.Console]System.Console::Write(int64)
        call void [System.Console]System.Console::WriteLine()
        ret
    }
}
