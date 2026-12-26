.assembly extern System.Runtime { .publickeytoken = (B0 3F 5F 7F 11 D5 0A 3A) .ver 4:0:0:0 }
.assembly extern System.Console { .publickeytoken = (B0 3F 5F 7F 11 D5 0A 3A) .ver 4:0:0:0 }
.assembly extern MachineHostIO { }
.assembly Program { }

.class public abstract sealed auto ansi Program
  extends [System.Runtime]System.Object
{
    .method public static int64 ut_obj_new436f756e746572(int64 'value') cil managed
    {
        .maxstack 3
        .locals init (int64 ut_obj_self)
        call int64 [MachineHostIO]MachineHostIO::map_create()
        stloc 0
        ldloc 0
        ldstr "tag"
        call int64 [MachineHostIO]MachineHostIO::text_value(string)
        ldc.i8 0
        call int64 [MachineHostIO]MachineHostIO::map_set(int64, int64, int64)
        pop
        ldloc 0
        ldstr ".value"
        call int64 [MachineHostIO]MachineHostIO::text_value(string)
        ldarg 0
        call int64 [MachineHostIO]MachineHostIO::map_set(int64, int64, int64)
        pop
        ldloc 0
        ret
    }

    .method public static int64 ut_obj_body0v696e637265617365(int64 ut_obj_self, int64 amount) cil managed
    {
        .maxstack 4
        ldarg 0
        ldstr ".value"
        call int64 [MachineHostIO]MachineHostIO::text_value(string)
        ldarg 0
        ldstr ".value"
        call int64 [MachineHostIO]MachineHostIO::text_value(string)
        call int64 [MachineHostIO]MachineHostIO::map_get(int64, int64)
        ldarg 1
        add
        call int64 [MachineHostIO]MachineHostIO::map_set(int64, int64, int64)
        pop
        ldc.i8 0
        ret
    }

    .method public static int64 ut_obj_body0r72656164(int64 ut_obj_self) cil managed
    {
        .maxstack 2
        ldarg 0
        ldstr ".value"
        call int64 [MachineHostIO]MachineHostIO::text_value(string)
        call int64 [MachineHostIO]MachineHostIO::map_get(int64, int64)
        ret
    }

    .method public static int64 ut_obj_call696e637265617365(int64 ut_obj_self, int64 ut_obj_arg1) cil managed
    {
        .maxstack 2
        ldarg 0
        ldstr "tag"
        call int64 [MachineHostIO]MachineHostIO::text_value(string)
        call int64 [MachineHostIO]MachineHostIO::map_get(int64, int64)
        ldc.i8 0
        bne.un L1
        ldarg 0
        ldarg 1
        call int64 Program::ut_obj_body0v696e637265617365(int64, int64)
        ret
        br L2
      L1:
      L2:
        ldarg 0
        ldstr "missing method"
        call int64 [MachineHostIO]MachineHostIO::text_value(string)
        call int64 [MachineHostIO]MachineHostIO::map_get(int64, int64)
        ret
    }

    .method public static int64 ut_obj_call72656164(int64 ut_obj_self) cil managed
    {
        .maxstack 2
        ldarg 0
        ldstr "tag"
        call int64 [MachineHostIO]MachineHostIO::text_value(string)
        call int64 [MachineHostIO]MachineHostIO::map_get(int64, int64)
        ldc.i8 0
        bne.un L1
        ldarg 0
        call int64 Program::ut_obj_body0r72656164(int64)
        ret
        br L2
      L1:
      L2:
        ldarg 0
        ldstr "missing method"
        call int64 [MachineHostIO]MachineHostIO::text_value(string)
        call int64 [MachineHostIO]MachineHostIO::map_get(int64, int64)
        ret
    }

    .method public static void Main() cil managed
    {
        .entrypoint
        .maxstack 2
        .locals init (int64 first, int64 second)
        ldc.i8 3
        call int64 Program::ut_obj_new436f756e746572(int64)
        stloc 0
        ldc.i8 7
        call int64 Program::ut_obj_new436f756e746572(int64)
        stloc 1
        ldloc 0
        ldc.i8 2
        call int64 Program::ut_obj_call696e637265617365(int64, int64)
        pop
        ldloc 0
        call int64 Program::ut_obj_call72656164(int64)
        call void [System.Console]System.Console::Write(int64)
        call void [System.Console]System.Console::WriteLine()
        ldloc 1
        call int64 Program::ut_obj_call72656164(int64)
        call void [System.Console]System.Console::Write(int64)
        call void [System.Console]System.Console::WriteLine()
        ret
    }
}
