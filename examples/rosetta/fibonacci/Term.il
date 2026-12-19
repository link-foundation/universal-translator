.assembly extern System.Runtime { .publickeytoken = (B0 3F 5F 7F 11 D5 0A 3A) .ver 4:0:0:0 }
.assembly extern System.Console { .publickeytoken = (B0 3F 5F 7F 11 D5 0A 3A) .ver 4:0:0:0 }
.assembly Program { }

.class public abstract sealed auto ansi Program extends [System.Runtime]System.Object
{
    .method public static int64 Term(int64 remaining) cil managed
    {
        .maxstack 4
        .locals init (int64 older, int64 newer)
        ldc.i8 0
        stloc 0
        ldc.i8 1
        stloc 1
      Guard:
        ldarg 0
        ldc.i8 1
        ble Done
        ldloc 0
        ldloc 1
        add
        stloc 0
        ldloc 1
        ldloc 0
        add
        stloc 1
        ldarg 0
        ldc.i8 2
        sub
        starg 0
        br Guard
      Done:
        ldloc 0
        ldarg 0
        ldloc 1
        ldloc 0
        sub
        mul
        add
        ret
    }

    .method public static void Main() cil managed
    {
        .entrypoint
        .maxstack 1
        ldc.i8 0
        call int64 Program::Term(int64)
        call void [System.Console]System.Console::WriteLine(int64)
        ldc.i8 1
        call int64 Program::Term(int64)
        call void [System.Console]System.Console::WriteLine(int64)
        ldc.i8 2
        call int64 Program::Term(int64)
        call void [System.Console]System.Console::WriteLine(int64)
        ldc.i8 7
        call int64 Program::Term(int64)
        call void [System.Console]System.Console::WriteLine(int64)
        ldc.i8 12
        call int64 Program::Term(int64)
        call void [System.Console]System.Console::WriteLine(int64)
        ldc.i8 20
        call int64 Program::Term(int64)
        call void [System.Console]System.Console::WriteLine(int64)
        ldc.i8 40
        call int64 Program::Term(int64)
        call void [System.Console]System.Console::WriteLine(int64)
        ret
    }
}
