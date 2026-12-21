// Print each command-line argument in order.

program Main;
uses CommonLibrary;

var
    ArgumentsList: array of UTF8String;
    Index: Int64;
    Argument: String;

begin
    ArgumentsList := CommonLibrary.ProcessArguments(False);
    for Index := 0 to Length(ArgumentsList) - 1 do
    begin
        Argument := ArgumentsList[Index];
        WriteLn(Argument);
    end;
end.
