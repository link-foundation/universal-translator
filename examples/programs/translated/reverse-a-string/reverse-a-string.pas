// Reverse the scalar values in a text

program Main;
{$codepage utf8}

// Universal Translator Unicode scalar operation: ut_scalar_characters
type ut_scalar_characters_array = array of UTF8String;
function ut_scalar_characters(text: UTF8String): ut_scalar_characters_array;
var
    position, first, count: SizeInt;
begin
    count := 0;
    for position := 1 to System.Length(text) do
        if (Ord(text[position]) and 192) <> 128 then Inc(count);
    ut_scalar_characters := nil;
    System.SetLength(ut_scalar_characters, count);
    position := 1;
    count := 0;
    while position <= System.Length(text) do
    begin
        first := position;
        Inc(position);
        while (position <= System.Length(text)) and ((Ord(text[position]) and 192) = 128) do
            Inc(position);
        ut_scalar_characters[count] := System.Copy(text, first, position - first);
        Inc(count);
    end;
end;

var
    Input: UTF8String;
    Reversed: UTF8String;
    Characters: array of UTF8String;
    Index: Int64;
    Scalar: UTF8String;

begin
    Input := System.UTF8String('a😀é');
    Reversed := '';
    Characters := ut_scalar_characters(Input);
    for Index := 0 to Length(Characters) - 1 do
    begin
        Scalar := Characters[Index];
        Reversed := System.Concat(Scalar, Reversed);
    end;
    WriteLn(Reversed);
end.
