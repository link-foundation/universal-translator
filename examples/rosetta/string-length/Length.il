.assembly extern System.Runtime {}
.assembly extern System.Console {}
.assembly extern MachineHostIO {}
.assembly Length {}

.class public Program extends [System.Runtime]System.Object {
  .method public static void Report(int64 sample) cil managed
  {
    .maxstack 2
    // @types _ text
    ldarg 0
    call int64 [MachineHostIO]MachineHostIO::text_utf8_length(int64)
    ldarg 0
    call int64 [MachineHostIO]MachineHostIO::text_scalar_length(int64)
    call void [System.Console]System.Console::WriteLine(int64)
    call void [System.Console]System.Console::WriteLine(int64)
    ret
  }

  .method public static void Main() cil managed
  {
    .entrypoint
    .maxstack 1
    ldstr bytearray (6d 00 f8 00 f8 00 73 00 65 00)
    call int64 [MachineHostIO]MachineHostIO::text_value(string)
    call void Program::Report(int64)
    ldstr bytearray (35 d8 18 dd 35 d8 2b dd 35 d8 26 dd 35 d8 20 dd 35 d8 2c dd 35 d8 21 dd 35 d8 22 dd)
    call int64 [MachineHostIO]MachineHostIO::text_value(string)
    call void Program::Report(int64)
    ldstr bytearray (4a 00 32 03 6f 00 32 03 73 00 32 03 65 00 01 03 32 03)
    call int64 [MachineHostIO]MachineHostIO::text_value(string)
    call void Program::Report(int64)
    ldstr ""
    call int64 [MachineHostIO]MachineHostIO::text_value(string)
    call void Program::Report(int64)
    ret
  }
}
