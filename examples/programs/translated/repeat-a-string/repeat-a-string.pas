program Main;

// Repeat a text a given number of times
function Repeat_(Text: AnsiString; Count: Int64): AnsiString;
var
    Result_: AnsiString;
    Index: Int64;
begin
    Result_ := '';
    for Index := 0 to Count - 1 do
    begin
        Result_ := System.Concat(Result_, Text);
    end;
    Exit(Result_);
end;

begin
    WriteLn(Repeat_('ha', 5));
    WriteLn(Repeat_('*', 3));
end.
