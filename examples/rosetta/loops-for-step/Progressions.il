.assembly extern System.Runtime { .publickeytoken = (B0 3F 5F 7F 11 D5 0A 3A) .ver 4:0:0:0 }
.assembly extern System.Console { .publickeytoken = (B0 3F 5F 7F 11 D5 0A 3A) .ver 4:0:0:0 }
.assembly Progressions { }

.class public abstract sealed auto ansi Progressions extends [System.Runtime]System.Object
{
    .method public static void Main() cil managed
    {
        .entrypoint
        .maxstack 2
        .locals init (int64 course)
        ldc.i8 -4
        stloc 0
      CrossZero:
        ldloc 0
        ldc.i8 7
        bgt MultiplesStart
        ldloc 0
        call void [System.Console]System.Console::WriteLine(int64)
        ldloc 0
        ldc.i8 3
        add
        stloc 0
        br CrossZero
      MultiplesStart:
        ldc.i8 0
        stloc 0
      Multiples:
        ldloc 0
        ldc.i8 10
        bgt Done
        ldloc 0
        call void [System.Console]System.Console::WriteLine(int64)
        ldloc 0
        ldc.i8 5
        add
        stloc 0
        br Multiples
      Done:
        ret
    }
}
