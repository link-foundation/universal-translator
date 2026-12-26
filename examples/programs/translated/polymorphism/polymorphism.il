.assembly extern System.Runtime { .publickeytoken = (B0 3F 5F 7F 11 D5 0A 3A) .ver 4:0:0:0 }
.assembly extern System.Console { .publickeytoken = (B0 3F 5F 7F 11 D5 0A 3A) .ver 4:0:0:0 }
.assembly extern MachineHostIO { }
.assembly Program { }

.class public abstract sealed auto ansi Program
  extends [System.Runtime]System.Object
{
    .method public static int64 ut_obj_new537175617265(int64 side) cil managed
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
        ldstr ".side"
        call int64 [MachineHostIO]MachineHostIO::text_value(string)
        ldarg 0
        call int64 [MachineHostIO]MachineHostIO::map_set(int64, int64, int64)
        pop
        ldloc 0
        ret
    }

    .method public static int64 ut_obj_body0r61726561(int64 ut_obj_self) cil managed
    {
        .maxstack 3
        ldarg 0
        ldstr ".side"
        call int64 [MachineHostIO]MachineHostIO::text_value(string)
        call int64 [MachineHostIO]MachineHostIO::map_get(int64, int64)
        ldarg 0
        ldstr ".side"
        call int64 [MachineHostIO]MachineHostIO::text_value(string)
        call int64 [MachineHostIO]MachineHostIO::map_get(int64, int64)
        mul
        ret
    }

    .method public static int64 ut_obj_new52656374616e676c65(int64 width, int64 height) cil managed
    {
        .maxstack 3
        .locals init (int64 ut_obj_self)
        call int64 [MachineHostIO]MachineHostIO::map_create()
        stloc 0
        ldloc 0
        ldstr "tag"
        call int64 [MachineHostIO]MachineHostIO::text_value(string)
        ldc.i8 1
        call int64 [MachineHostIO]MachineHostIO::map_set(int64, int64, int64)
        pop
        ldloc 0
        ldstr ".width"
        call int64 [MachineHostIO]MachineHostIO::text_value(string)
        ldarg 0
        call int64 [MachineHostIO]MachineHostIO::map_set(int64, int64, int64)
        pop
        ldloc 0
        ldstr ".height"
        call int64 [MachineHostIO]MachineHostIO::text_value(string)
        ldarg 1
        call int64 [MachineHostIO]MachineHostIO::map_set(int64, int64, int64)
        pop
        ldloc 0
        ret
    }

    .method public static int64 ut_obj_body1r61726561(int64 ut_obj_self) cil managed
    {
        .maxstack 3
        ldarg 0
        ldstr ".width"
        call int64 [MachineHostIO]MachineHostIO::text_value(string)
        call int64 [MachineHostIO]MachineHostIO::map_get(int64, int64)
        ldarg 0
        ldstr ".height"
        call int64 [MachineHostIO]MachineHostIO::text_value(string)
        call int64 [MachineHostIO]MachineHostIO::map_get(int64, int64)
        mul
        ret
    }

    .method public static int64 ut_obj_call61726561(int64 ut_obj_self) cil managed
    {
        .maxstack 2
        ldarg 0
        ldstr "tag"
        call int64 [MachineHostIO]MachineHostIO::text_value(string)
        call int64 [MachineHostIO]MachineHostIO::map_get(int64, int64)
        ldc.i8 0
        bne.un L1
        ldarg 0
        call int64 Program::ut_obj_body0r61726561(int64)
        ret
        br L2
      L1:
      L2:
        ldarg 0
        ldstr "tag"
        call int64 [MachineHostIO]MachineHostIO::text_value(string)
        call int64 [MachineHostIO]MachineHostIO::map_get(int64, int64)
        ldc.i8 1
        bne.un L3
        ldarg 0
        call int64 Program::ut_obj_body1r61726561(int64)
        ret
        br L4
      L3:
      L4:
        ldarg 0
        ldstr "missing method"
        call int64 [MachineHostIO]MachineHostIO::text_value(string)
        call int64 [MachineHostIO]MachineHostIO::map_get(int64, int64)
        ret
    }

    .method public static void ShowArea(int64 shape) cil managed
    {
        .maxstack 1
        ldarg 0
        call int64 Program::ut_obj_call61726561(int64)
        call void [System.Console]System.Console::Write(int64)
        call void [System.Console]System.Console::WriteLine()
        ret
    }

    .method public static void Main() cil managed
    {
        .entrypoint
        .maxstack 2
        ldc.i8 4
        call int64 Program::ut_obj_new537175617265(int64)
        call void Program::ShowArea(int64)
        ldc.i8 4
        ldc.i8 5
        call int64 Program::ut_obj_new52656374616e676c65(int64, int64)
        call void Program::ShowArea(int64)
        ret
    }
}
