// Count non-overlapping occurrences of a substring

.assembly extern System.Runtime { .publickeytoken = (B0 3F 5F 7F 11 D5 0A 3A) .ver 4:0:0:0 }
.assembly extern System.Console { .publickeytoken = (B0 3F 5F 7F 11 D5 0A 3A) .ver 4:0:0:0 }
.assembly extern MachineHostIO { }
.assembly Program { }

.class public abstract sealed auto ansi Program
  extends [System.Runtime]System.Object
{
    .method public static int64 Occurrences(int64 haystack, int64 needle) cil managed
    {
        .maxstack 4
        .locals init (int64 width, int64 count, int64 index, int64 size)
        // @types _ text text _ _ _ _
        ldarg 1
        call int64 [MachineHostIO]MachineHostIO::text_scalar_length(int64)
        stloc 0
        ldloc 0
        ldc.i8 0
        bne.un L1
        ldc.i8 0
        ret
        br L2
      L1:
      L2:
        ldc.i8 0
        stloc 1
        ldc.i8 0
        stloc 2
        ldarg 0
        call int64 [MachineHostIO]MachineHostIO::text_scalar_length(int64)
        stloc 3
      L3:
        ldloc 2
        ldloc 0
        add
        ldloc 3
        bgt L4
        ldarg 0
        ldloc 2
        ldloc 2
        ldloc 0
        add
        call int64 [MachineHostIO]MachineHostIO::text_scalar_slice(int64, int64, int64)
        ldarg 1
        bne.un L5
        ldloc 1
        ldc.i8 1
        add
        stloc 1
        ldloc 2
        ldloc 0
        add
        stloc 2
        br L6
      L5:
        ldloc 2
        ldc.i8 1
        add
        stloc 2
      L6:
        br L3
      L4:
        ldloc 1
        ret
    }

    .method public static void Main() cil managed
    {
        .entrypoint
        .maxstack 2
        ldstr bytearray (3d d8 00 de 61 00 3d d8 00 de 61 00 3d d8 00 de)
        call int64 [MachineHostIO]MachineHostIO::text_value(string)
        ldstr bytearray (3d d8 00 de 61 00)
        call int64 [MachineHostIO]MachineHostIO::text_value(string)
        call int64 Program::Occurrences(int64, int64)
        call void [System.Console]System.Console::Write(int64)
        call void [System.Console]System.Console::WriteLine()
        ldstr "aaaaa"
        call int64 [MachineHostIO]MachineHostIO::text_value(string)
        ldstr "aa"
        call int64 [MachineHostIO]MachineHostIO::text_value(string)
        call int64 Program::Occurrences(int64, int64)
        call void [System.Console]System.Console::Write(int64)
        call void [System.Console]System.Console::WriteLine()
        ldstr bytearray (3d d8 00 de)
        call int64 [MachineHostIO]MachineHostIO::text_value(string)
        ldstr ""
        call int64 [MachineHostIO]MachineHostIO::text_value(string)
        call int64 Program::Occurrences(int64, int64)
        call void [System.Console]System.Console::Write(int64)
        call void [System.Console]System.Console::WriteLine()
        ret
    }
}
