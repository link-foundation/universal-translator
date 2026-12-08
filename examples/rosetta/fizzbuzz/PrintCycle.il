.assembly extern System.Runtime { .publickeytoken = (B0 3F 5F 7F 11 D5 0A 3A) .ver 4:0:0:0 }
.assembly extern System.Console { .publickeytoken = (B0 3F 5F 7F 11 D5 0A 3A) .ver 4:0:0:0 }
.assembly Program { }

.class public abstract sealed auto ansi Program
  extends [System.Runtime]System.Object
{
    .method public static void printValue(int64 item) cil managed
    {
        .maxstack 2
        ldarg 0
        ldc.i8 5
        rem
        ldc.i8 0
        bne.un ordinary
        ldarg 0
        ldc.i8 3
        rem
        ldc.i8 0
        bne.un buzz
        ldstr "FizzBuzz"
        call void [System.Console]System.Console::WriteLine(string)
        br finishFive
      buzz:
        ldstr "Buzz"
        call void [System.Console]System.Console::WriteLine(string)
      finishFive:
        br finish
      ordinary:
        ldarg 0
        ldc.i8 3
        rem
        ldc.i8 0
        bne.un digits
        ldstr "Fizz"
        call void [System.Console]System.Console::WriteLine(string)
        br finishOrdinary
      digits:
        ldarg 0
        call void [System.Console]System.Console::WriteLine(int64)
      finishOrdinary:
      finish:
        ret
    }

    .method public static void Main() cil managed
    {
        .entrypoint
        .maxstack 2
        .locals init (int64 item)
        ldc.i8 1
        stloc 0
      again:
        ldloc 0
        ldc.i8 100
        bgt complete
        ldloc 0
        call void Program::printValue(int64)
        ldloc 0
        ldc.i8 1
        add
        stloc 0
        br again
      complete:
        ret
    }
}
