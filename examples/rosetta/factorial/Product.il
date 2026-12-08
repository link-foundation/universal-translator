.assembly extern System.Runtime { .publickeytoken = (B0 3F 5F 7F 11 D5 0A 3A) .ver 4:0:0:0 }
.assembly extern System.Console { .publickeytoken = (B0 3F 5F 7F 11 D5 0A 3A) .ver 4:0:0:0 }
.assembly Program { }

.class public abstract sealed auto ansi Program extends [System.Runtime]System.Object
{
    .method public static int64 ProductTo(int64 bound) cil managed
    {
        .maxstack 2
        .locals init (int64 factor, int64 product)
        ldc.i8 2
        stloc 0
        ldc.i8 1
        stloc 1
      Guard:
        ldloc 0
        ldarg 0
        bgt Done
        ldloc 1
        ldloc 0
        mul
        stloc 1
        ldloc 0
        ldc.i8 1
        add
        stloc 0
        br Guard
      Done:
        ldloc 1
        ret
    }

    .method public static void Main() cil managed
    {
        .entrypoint
        .maxstack 1
        ldc.i8 0
        call int64 Program::ProductTo(int64)
        call void [System.Console]System.Console::WriteLine(int64)
        ldc.i8 1
        call int64 Program::ProductTo(int64)
        call void [System.Console]System.Console::WriteLine(int64)
        ldc.i8 5
        call int64 Program::ProductTo(int64)
        call void [System.Console]System.Console::WriteLine(int64)
        ldc.i8 10
        call int64 Program::ProductTo(int64)
        call void [System.Console]System.Console::WriteLine(int64)
        ret
    }
}
