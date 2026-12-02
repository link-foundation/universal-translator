// Copy the entire input file to a new file without changing its bytes.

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
        .maxstack 2
        .locals init (int64 contents)
        // @types _ text
        ldstr "input.txt"
        call int64 [MachineHostIO]MachineHostIO::text_value(string)
        call int64 [MachineHostIO]MachineHostIO::read_file(int64)
        stloc 0
        ldstr "output.txt"
        call int64 [MachineHostIO]MachineHostIO::text_value(string)
        ldloc 0
        call int64 [MachineHostIO]MachineHostIO::write_file(int64, int64)
        pop
        ret
    }
}
