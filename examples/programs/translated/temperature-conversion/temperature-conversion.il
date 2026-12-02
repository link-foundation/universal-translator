.assembly extern System.Runtime { .publickeytoken = (B0 3F 5F 7F 11 D5 0A 3A) .ver 4:0:0:0 }
.assembly extern System.Console { .publickeytoken = (B0 3F 5F 7F 11 D5 0A 3A) .ver 4:0:0:0 }
.assembly Program { }

.class public abstract sealed auto ansi Program
  extends [System.Runtime]System.Object
{
    // Convert temperatures between Celsius and Fahrenheit
    .method public static float64 ToFahrenheit(float64 celsius) cil managed
    {
        .maxstack 2
        ldarg 0
        ldc.r8 9.0
        mul
        ldc.r8 5.0
        div
        ldc.r8 32.0
        add
        ret
    }

    .method public static float64 ToCelsius(float64 fahrenheit) cil managed
    {
        .maxstack 2
        ldarg 0
        ldc.r8 32.0
        sub
        ldc.r8 5.0
        mul
        ldc.r8 9.0
        div
        ret
    }

    .method public static void Main() cil managed
    {
        .entrypoint
        .maxstack 1
        ldc.r8 37.5
        call float64 Program::ToFahrenheit(float64)
        call void Program::PrintReal(float64)
        call void [System.Console]System.Console::WriteLine()
        ldc.r8 -17.5
        call float64 Program::ToFahrenheit(float64)
        call void Program::PrintReal(float64)
        call void [System.Console]System.Console::WriteLine()
        ldc.r8 99.5
        call float64 Program::ToCelsius(float64)
        call void Program::PrintReal(float64)
        call void [System.Console]System.Console::WriteLine()
        ldc.r8 0.5
        call float64 Program::ToCelsius(float64)
        call void Program::PrintReal(float64)
        call void [System.Console]System.Console::WriteLine()
        ret
    }

    .method private static void PrintReal(float64 number) cil managed
    {
        .maxstack 5
        .locals init (string written, int32 exponent_at, int32 exponent,
                      string mantissa, int32 sign, int32 whole)
        ldarga 0
        ldstr "G"
        call class [System.Runtime]System.Globalization.CultureInfo [System.Runtime]System.Globalization.CultureInfo::get_InvariantCulture()
        call instance string [System.Runtime]System.Double::ToString(string, class [System.Runtime]System.IFormatProvider)
        stloc 0
        ldloc 0
        ldc.i4 69
        callvirt instance int32 [System.Runtime]System.String::IndexOf(char)
        stloc 1
        ldloc 1
        ldc.i4.0
        blt unchanged
        ldloc 0
        ldloc 1
        ldc.i4.1
        add
        callvirt instance string [System.Runtime]System.String::Substring(int32)
        call int32 [System.Runtime]System.Int32::Parse(string)
        stloc 2
        ldloc 0
        ldc.i4.0
        ldloc 1
        callvirt instance string [System.Runtime]System.String::Substring(int32, int32)
        stloc 3
        ldloc 2
        ldc.i4.s -6
        blt scientific
        ldloc 2
        ldc.i4.s 21
        bge scientific
        ldloc 3
        ldc.i4.0
        callvirt instance char [System.Runtime]System.String::get_Chars(int32)
        ldc.i4.s 45
        ceq
        stloc 4
        ldloc 3
        ldstr "."
        ldstr ""
        callvirt instance string [System.Runtime]System.String::Replace(string, string)
        stloc 3
        ldloc 2
        ldc.i4.1
        add
        stloc 5
        ldloc 5
        ldc.i4.0
        ble leading
        ldloc 5
        ldloc 4
        add
        ldloc 3
        callvirt instance int32 [System.Runtime]System.String::get_Length()
        bge trailing
        ldloc 3
        ldloc 5
        ldloc 4
        add
        ldstr "."
        callvirt instance string [System.Runtime]System.String::Insert(int32, string)
        br print
      trailing:
        ldloc 3
        ldloc 5
        ldloc 4
        add
        ldc.i4.s 48
        callvirt instance string [System.Runtime]System.String::PadRight(int32, char)
        br print
      leading:
        ldloc 3
        ldc.i4.0
        ldloc 4
        callvirt instance string [System.Runtime]System.String::Substring(int32, int32)
        ldstr "0."
        ldc.i4.s 48
        ldloc 5
        neg
        newobj instance void [System.Runtime]System.String::.ctor(char, int32)
        ldloc 3
        ldloc 4
        callvirt instance string [System.Runtime]System.String::Substring(int32)
        call string [System.Runtime]System.String::Concat(string, string, string, string)
        br print
      scientific:
        ldloc 0
        ldc.i4.s 69
        ldc.i4.s 101
        callvirt instance string [System.Runtime]System.String::Replace(char, char)
        ldstr "e-0"
        ldstr "e-"
        callvirt instance string [System.Runtime]System.String::Replace(string, string)
        ldstr "e+0"
        ldstr "e+"
        callvirt instance string [System.Runtime]System.String::Replace(string, string)
        br print
      unchanged:
        ldloc 0
      print:
        call void [System.Console]System.Console::Write(string)
        ret
    }
}
