// Read and print one line supplied on standard input.

program Main;
{$codepage utf8}
uses CommonLibrary;

var
    Line: UTF8String;

begin
    Line := ReadLine();
    WriteLn(Line);
end.
