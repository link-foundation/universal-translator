.assembly extern System.Runtime { .publickeytoken = (B0 3F 5F 7F 11 D5 0A 3A) .ver 4:0:0:0 }
.assembly extern System.Console { .publickeytoken = (B0 3F 5F 7F 11 D5 0A 3A) .ver 4:0:0:0 }
.assembly Triangle { }

.class public abstract sealed auto ansi Triangle extends [System.Runtime]System.Object
{
    .method public static void Main() cil managed
    {
        .entrypoint
        .maxstack 2
        .locals init (int64 length, int64 position)
        ldc.i8 1
        stloc 0
      Row:
        ldloc 0
        ldc.i8 5
        bgt Done
        ldc.i8 1
        stloc 1
      Column:
        ldloc 1
        ldloc 0
        bgt EndRow
        ldstr "*"
        call void [System.Console]System.Console::Write(string)
        ldloc 1
        ldc.i8 1
        add
        stloc 1
        br Column
      EndRow:
        call void [System.Console]System.Console::WriteLine()
        ldloc 0
        ldc.i8 1
        add
        stloc 0
        br Row
      Done:
        ret
    }
}
