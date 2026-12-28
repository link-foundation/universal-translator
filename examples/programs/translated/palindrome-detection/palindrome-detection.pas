// Check if a text reads the same in both directions

program Main;
{$codepage utf8}

// Universal Translator Unicode scalar operation: ut_scalar_length
function ut_scalar_length(text: UTF8String): Int64;
begin
    Exit(System.Length(System.UnicodeStringToUCS4String(System.UTF8Decode(text))) - 1);
end;

// Universal Translator Unicode scalar operation: ut_scalar_at
function ut_scalar_at(text: UTF8String; index: Int64): UTF8String;
var
    position, first: Int64;
begin
    if index < 0 then Exit('');
    first := 0;
    for position := 1 to System.Length(text) do
    begin
        if (Ord(text[position]) and 192) = 128 then Continue;
        if first > 0 then Exit(System.Copy(text, first, position - first));
        if index = 0 then first := position;
        Dec(index);
    end;
    if first = 0 then Exit('');
    Exit(System.Copy(text, first, System.Length(text) - first + 1));
end;

// Universal Translator Unicode scalar operation: ut_scalar_compare
function ut_scalar_compare(left, right: UTF8String): Int64;
var
    position: Int64;
begin
    for position := 1 to System.Length(left) do
    begin
        if position > System.Length(right) then Exit(1);
        if Ord(left[position]) < Ord(right[position]) then Exit(-1);
        if Ord(left[position]) > Ord(right[position]) then Exit(1);
    end;
    if System.Length(left) < System.Length(right) then Exit(-1);
    Exit(0);
end;

function Palindrome(Input: UTF8String): UTF8String;
var
    Size: Int64;
    Index: Int64;
    First: UTF8String;
    Last: UTF8String;
begin
    Size := ut_scalar_length(Input);
    for Index := 0 to Size - 1 do
    begin
        First := ut_scalar_at(Input, Index);
        Last := ut_scalar_at(Input, Size - Index - 1);
        if ut_scalar_compare(First, Last) <> 0 then
        begin
            Exit('no');
        end;
    end;
    Exit('yes');
end;

begin
    WriteLn(Palindrome(System.UTF8String('😀a😀')));
    WriteLn(Palindrome(System.UTF8String('😀ab')));
    WriteLn(Palindrome(''));
end.
