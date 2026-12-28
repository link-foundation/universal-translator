// Count the scalar values in a text

program Main;
{$codepage utf8}

// Universal Translator Unicode scalar operation: ut_scalar_length
function ut_scalar_length(text: UTF8String): Int64;
begin
    Exit(System.Length(System.UnicodeStringToUCS4String(System.UTF8Decode(text))) - 1);
end;

var
    Input: UTF8String;

begin
    Input := System.UTF8String('a😀é');
    WriteLn(ut_scalar_length(Input));
    WriteLn(ut_scalar_length(''));
end.
