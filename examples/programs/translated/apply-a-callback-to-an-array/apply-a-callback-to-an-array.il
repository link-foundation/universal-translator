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

    .method public static int64 ut_fn_eval0(int64 ut_fn_env, int64 'value') cil managed
    {
        .maxstack 2
        ldarg 1
        ldc.i8 3
        mul
        ret
    }

    .method public static void ApplyToEach(int64 callback) cil managed
    {
        .maxstack 4
        .locals init (int64[] values, int64 index, int64 'value')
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
        stloc 0
        ldc.i8 0
        stloc 1
      L1:
        ldloc 1
        ldloc 0
        ldlen
        conv.i8
        bge L2
        ldloc 0
        ldloc 1
        conv.ovf.i
        ldelem.i8
        stloc 2
        ldarg 0
        ldloc 2
        call int64 Program::ut_fn_apply(int64, int64)
        call void [System.Console]System.Console::Write(int64)
        call void [System.Console]System.Console::WriteLine()
        ldloc 1
        ldc.i8 1
        add
        stloc 1
        br L1
      L2:
        ret
    }

    .method public static void Main() cil managed
    {
        .entrypoint
        .maxstack 1
        call int64 Program::ut_fn_make0()
        call void Program::ApplyToEach(int64)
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
