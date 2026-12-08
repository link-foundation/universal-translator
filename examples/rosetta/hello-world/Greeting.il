.assembly extern System.Runtime {}
.assembly extern System.Console {}
.assembly Greeting {}
.class public Greeting extends [System.Runtime]System.Object {
  .method public static void Main() cil managed
  {
    .entrypoint
    .maxstack 1
    ldstr "Hello world!"
    call void [System.Console]System.Console::WriteLine(string)
    ret
  }
}
