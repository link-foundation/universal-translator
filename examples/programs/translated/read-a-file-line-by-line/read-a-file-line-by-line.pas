// Print each line of a UTF-8 file.

program Main;
{$codepage utf8}
uses CommonLibrary;

var
    Lines: array of UTF8String;
    Index: Int64;
    Line: UTF8String;

begin
    Lines := ReadFileLines('input.txt');
    for Index := 0 to Length(Lines) - 1 do
    begin
        Line := Lines[Index];
        WriteLn(Line);
    end;
end.
