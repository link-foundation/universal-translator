// Read and print one line supplied on standard input.

.assembly extern System.Runtime { .publickeytoken = (B0 3F 5F 7F 11 D5 0A 3A) .ver 4:0:0:0 }
.assembly extern System.Console { .publickeytoken = (B0 3F 5F 7F 11 D5 0A 3A) .ver 4:0:0:0 }
.assembly extern MachineHostIO { }
.assembly Program { }

.class public abstract sealed auto ansi Program
  extends [System.Runtime]System.Object
{
    .method public static void Main() cil managed
    {
        .entrypoint
        .maxstack 1
        .locals init (int64 line)
        // @types _ text
        call int64 [MachineHostIO]MachineHostIO::read_line()
        stloc 0
        ldloc 0
        call void [MachineHostIO]MachineHostIO::print_text_value(int64)
        call void [System.Console]System.Console::WriteLine()
        ret
    }
}
