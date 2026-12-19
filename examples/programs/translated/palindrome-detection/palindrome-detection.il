// Check if a text reads the same in both directions

.assembly extern System.Runtime { .publickeytoken = (B0 3F 5F 7F 11 D5 0A 3A) .ver 4:0:0:0 }
.assembly extern System.Console { .publickeytoken = (B0 3F 5F 7F 11 D5 0A 3A) .ver 4:0:0:0 }
.assembly extern MachineHostIO { }
.assembly Program { }

.class public abstract sealed auto ansi Program
  extends [System.Runtime]System.Object
{
    .method public static int64 Palindrome(int64 input) cil managed
    {
        .maxstack 3
        .locals init (int64 size, int64 index, int64 first, int64 last)
        // @types text text _ _ text text
        ldarg 0
        call int64 [MachineHostIO]MachineHostIO::text_scalar_length(int64)
        stloc 0
        ldc.i8 0
        stloc 1
      L1:
        ldloc 1
        ldloc 0
        bge L2
        ldarg 0
        ldloc 1
        call int64 [MachineHostIO]MachineHostIO::text_scalar_at(int64, int64)
        stloc 2
        ldarg 0
        ldloc 0
        ldloc 1
        sub
        ldc.i8 1
        sub
        call int64 [MachineHostIO]MachineHostIO::text_scalar_at(int64, int64)
        stloc 3
        ldloc 2
        ldloc 3
        beq L3
        ldstr "no"
        call int64 [MachineHostIO]MachineHostIO::text_value(string)
        ret
        br L4
      L3:
      L4:
        ldloc 1
        ldc.i8 1
        add
        stloc 1
        br L1
      L2:
        ldstr "yes"
        call int64 [MachineHostIO]MachineHostIO::text_value(string)
        ret
    }

    .method public static void Main() cil managed
    {
        .entrypoint
        .maxstack 1
        ldstr bytearray (3d d8 00 de 61 00 3d d8 00 de)
        call int64 [MachineHostIO]MachineHostIO::text_value(string)
        call int64 Program::Palindrome(int64)
        call void [MachineHostIO]MachineHostIO::print_text_value(int64)
        call void [System.Console]System.Console::WriteLine()
        ldstr bytearray (3d d8 00 de 61 00 62 00)
        call int64 [MachineHostIO]MachineHostIO::text_value(string)
        call int64 Program::Palindrome(int64)
        call void [MachineHostIO]MachineHostIO::print_text_value(int64)
        call void [System.Console]System.Console::WriteLine()
        ldstr ""
        call int64 [MachineHostIO]MachineHostIO::text_value(string)
        call int64 Program::Palindrome(int64)
        call void [MachineHostIO]MachineHostIO::print_text_value(int64)
        call void [System.Console]System.Console::WriteLine()
        ret
    }
}
