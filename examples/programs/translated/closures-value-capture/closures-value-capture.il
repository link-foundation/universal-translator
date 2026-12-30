.assembly extern System.Runtime { .publickeytoken = (B0 3F 5F 7F 11 D5 0A 3A) .ver 4:0:0:0 }
.assembly extern System.Console { .publickeytoken = (B0 3F 5F 7F 11 D5 0A 3A) .ver 4:0:0:0 }
.assembly extern MachineHostIO { }
.assembly Program { }

.class public abstract sealed auto ansi Program
  extends [System.Runtime]System.Object
{
    .method public static int64 ut_fn_apply(int64 ut_fn_env, int64 ut_fn_arg) cil managed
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
        call int64 Program::ut_fn_eval0(int64, int64)
        ret
        br L2
      L1:
      L2:
        ldc.i8 0
        ret
    }

    .method public static int64 ut_fn_make0(int64 ut_fn_slot0, int64 ut_fn_slot1) cil managed
    {
        .maxstack 3
        .locals init (int64 ut_fn_env)
        call int64 [MachineHostIO]MachineHostIO::map_create()
        stloc 0
        ldloc 0
        ldstr "tag"
        call int64 [MachineHostIO]MachineHostIO::text_value(string)
        ldc.i8 0
        call int64 [MachineHostIO]MachineHostIO::map_set(int64, int64, int64)
        pop
        ldloc 0
        ldstr "0"
        call int64 [MachineHostIO]MachineHostIO::text_value(string)
        ldarg 0
        call int64 [MachineHostIO]MachineHostIO::map_set(int64, int64, int64)
        pop
        ldloc 0
        ldstr "1"
        call int64 [MachineHostIO]MachineHostIO::text_value(string)
        ldarg 1
        call int64 [MachineHostIO]MachineHostIO::map_set(int64, int64, int64)
        pop
        ldloc 0
        ret
    }

    .method public static int64 ut_fn_eval0(int64 ut_fn_env, int64 'value') cil managed
    {
        .maxstack 4
        ldarg 1
        ldarg 0
        ldstr "0"
        call int64 [MachineHostIO]MachineHostIO::text_value(string)
        call int64 [MachineHostIO]MachineHostIO::map_get(int64, int64)
        ldarg 0
        ldstr "1"
        call int64 [MachineHostIO]MachineHostIO::text_value(string)
        call int64 [MachineHostIO]MachineHostIO::map_get(int64, int64)
        mul
        add
        ret
    }

    .method public static int64 MakeAdder(int64 offset) cil managed
    {
        .maxstack 2
        .locals init (int64 scale, int64 'add')
        ldc.i8 2
        stloc 0
        ldarg 0
        ldloc 0
        call int64 Program::ut_fn_make0(int64, int64)
        stloc 1
        ldloc 1
        ret
    }

    .method public static void Main() cil managed
    {
        .entrypoint
        .maxstack 2
        .locals init (int64 addSix, int64 addTen)
        ldc.i8 3
        call int64 Program::MakeAdder(int64)
        stloc 0
        ldc.i8 5
        call int64 Program::MakeAdder(int64)
        stloc 1
        ldloc 0
        ldc.i8 10
        call int64 Program::ut_fn_apply(int64, int64)
        call void [System.Console]System.Console::Write(int64)
        call void [System.Console]System.Console::WriteLine()
        ldloc 1
        ldc.i8 10
        call int64 Program::ut_fn_apply(int64, int64)
        call void [System.Console]System.Console::Write(int64)
        call void [System.Console]System.Console::WriteLine()
        ldloc 0
        ldc.i8 20
        call int64 Program::ut_fn_apply(int64, int64)
        call void [System.Console]System.Console::Write(int64)
        call void [System.Console]System.Console::WriteLine()
        ret
    }
}
