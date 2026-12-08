.assembly extern System.Runtime { .publickeytoken = (B0 3F 5F 7F 11 D5 0A 3A) .ver 4:0:0:0 }
.assembly extern System.Console { .publickeytoken = (B0 3F 5F 7F 11 D5 0A 3A) .ver 4:0:0:0 }
.assembly Squares { }

.class public abstract sealed auto ansi Squares extends [System.Runtime]System.Object
{
    .method public static void Main() cil managed
    {
        .entrypoint
        .maxstack 2
        .locals init (int64 root)
        ldc.i8 1
        stloc 0
      Guard:
        ldloc 0
        ldc.i8 10
        bgt Done
        ldloc 0
        ldloc 0
        mul
        call void [System.Console]System.Console::WriteLine(int64)
        ldloc 0
        ldc.i8 1
        add
        stloc 0
        br Guard
      Done:
        ret
    }
}
