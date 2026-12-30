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
        .maxstack 4
        .locals init (int64 signedValue, int64[] items, int64 text)
        // @types _ _ _ text
        // Find an absolute value and count the elements of an array and a string.
        ldc.i8 -4
        stloc 0
        ldc.i8 3
        ldc.i8 0
        call int64[] Program::NewArray(int64, int64)
        dup
        ldc.i8 0
        conv.ovf.i
        ldc.i8 1
        stelem.i8
        dup
        ldc.i8 1
        conv.ovf.i
        ldc.i8 2
        stelem.i8
        dup
        ldc.i8 2
        conv.ovf.i
        ldc.i8 3
        stelem.i8
        stloc 1
        ldstr bytearray (61 00 3d d8 00 de)
        call int64 [MachineHostIO]MachineHostIO::text_value(string)
        stloc 2
        ldloc 0
        call int64 [MachineHostIO]MachineHostIO::absolute_integer(int64)
        call void [System.Console]System.Console::Write(int64)
        call void [System.Console]System.Console::WriteLine()
        ldloc 1
        ldlen
        conv.i8
        call void [System.Console]System.Console::Write(int64)
        call void [System.Console]System.Console::WriteLine()
        ldloc 2
        call int64 [MachineHostIO]MachineHostIO::text_utf16_length(int64)
        call void [System.Console]System.Console::Write(int64)
        call void [System.Console]System.Console::WriteLine()
        ret
    }

    .method private static int64[] NewArray(int64 length, int64 fill) cil managed
    {
        .maxstack 3
        ldarg 0
        conv.ovf.i
        newarr [System.Runtime]System.Int64
        dup
        ldarg 1
        call void [System.Runtime]System.Array::Fill<int64>(!!0[], !!0)
        ret
    }
}
