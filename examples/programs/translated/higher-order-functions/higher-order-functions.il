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
        ldarg 0
        ldstr "tag"
        call int64 [MachineHostIO]MachineHostIO::text_value(string)
        call int64 [MachineHostIO]MachineHostIO::map_get(int64, int64)
        ldc.i8 1
        bne.un L3
        ldarg 1
        call int64 Program::Double(int64)
        ret
        br L4
      L3:
      L4:
        ldc.i8 0
        ret
    }

    .method public static int64 ut_fn_make0() cil managed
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
        ret
    }

    .method public static int64 ut_fn_make1() cil managed
    {
        .maxstack 3
        .locals init (int64 ut_fn_env)
        call int64 [MachineHostIO]MachineHostIO::map_create()
        stloc 0
        ldloc 0
        ldstr "tag"
        call int64 [MachineHostIO]MachineHostIO::text_value(string)
        ldc.i8 1
        call int64 [MachineHostIO]MachineHostIO::map_set(int64, int64, int64)
        pop
        ldloc 0
        ret
    }

    .method public static int64 ut_fn_eval0(int64 ut_fn_env, int64 'value') cil managed
    {
        .maxstack 2
        ldarg 1
        ldc.i8 3
        add
        ret
    }

    .method public static int64 Double(int64 'value') cil managed
    {
        .maxstack 2
        ldarg 0
        ldc.i8 2
        mul
        ret
    }

    .method public static int64 ApplyTwice(int64 callback, int64 'value') cil managed
    {
        .maxstack 3
        ldarg 0
        ldarg 0
        ldarg 1
        call int64 Program::ut_fn_apply(int64, int64)
        call int64 Program::ut_fn_apply(int64, int64)
        ret
    }

    .method public static void Main() cil managed
    {
        .entrypoint
        .maxstack 2
        .locals init (int64 operation)
        call int64 Program::ut_fn_make1()
        stloc 0
        ldloc 0
        ldc.i8 7
        call int64 Program::ApplyTwice(int64, int64)
        call void [System.Console]System.Console::Write(int64)
        call void [System.Console]System.Console::WriteLine()
        call int64 Program::ut_fn_make0()
        ldc.i8 7
        call int64 Program::ApplyTwice(int64, int64)
        call void [System.Console]System.Console::Write(int64)
        call void [System.Console]System.Console::WriteLine()
        ret
    }
}
