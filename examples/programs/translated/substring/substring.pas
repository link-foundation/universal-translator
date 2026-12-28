// Extract a range by scalar position

program Main;
{$codepage utf8}

// Universal Translator Unicode scalar operation: ut_scalar_slice
function ut_scalar_slice(text: UTF8String; first, last: Int64): UTF8String;
var
    position, start, i: Int64;
begin
    start := 0;
    position := 0;
    for i := 1 to System.Length(text) do
    begin
        if (Ord(text[i]) and 192) = 128 then Continue;
        if position >= last then
        begin
            if start = 0 then Exit('');
            Exit(System.Copy(text, start, i - start));
        end;
        if (position >= first) and (start = 0) then start := i;
        Inc(position);
    end;
    if start = 0 then Exit('');
    Exit(System.Copy(text, start, System.Length(text) - start + 1));
end;

var
    Input: UTF8String;

begin
    Input := System.UTF8String('a😀éz');
    WriteLn(ut_scalar_slice(Input, 1, 4));
    WriteLn(ut_scalar_slice(Input, -2, 2));
    WriteLn(ut_scalar_slice(Input, 4, 2));
end.
