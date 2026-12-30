// Count non-overlapping occurrences of a substring

program Main;
{$codepage utf8}

// Universal Translator Unicode scalar operation: ut_scalar_length
function ut_scalar_length(text: UTF8String): Int64;
begin
    Exit(System.Length(System.UnicodeStringToUCS4String(System.UTF8Decode(text))) - 1);
end;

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

function Occurrences(Haystack: UTF8String; Needle: UTF8String): Int64;
var
    Width: Int64;
    Count: Int64;
    Index: Int64;
    Size: Int64;
begin
    Width := ut_scalar_length(Needle);
    if Width = 0 then
    begin
        Exit(0);
    end;
    Count := 0;
    Index := 0;
    Size := ut_scalar_length(Haystack);
    while Index + Width <= Size do
    begin
        if ut_scalar_compare(ut_scalar_slice(Haystack, Index, Index + Width), Needle) = 0 then
        begin
            Count := Count + 1;
            Index := Index + Width;
        end
        else
        begin
            Index := Index + 1;
        end;
    end;
    Exit(Count);
end;

begin
    WriteLn(Occurrences(System.UTF8String('😀a😀a😀'), System.UTF8String('😀a')));
    WriteLn(Occurrences('aaaaa', 'aa'));
    WriteLn(Occurrences(System.UTF8String('😀'), ''));
end.
