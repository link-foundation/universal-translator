program Main;
uses CommonLibrary;

var
    Stack: Int64;

begin
    Stack := StackCreate();
    StackPush(Stack, 1);
    StackPush(Stack, 2);
    WriteLn(StackPeek(Stack));
    WriteLn(StackPop(Stack));
    WriteLn(StackPop(Stack));
    WriteLn(StackSize(Stack));
end.
