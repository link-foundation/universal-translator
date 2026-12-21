// Copy the entire input file to a new file without changing its bytes.

program Main;
{$codepage utf8}
uses CommonLibrary;

var
    Contents: UTF8String;

begin
    Contents := ReadFile('input.txt');
    WriteFile('output.txt', Contents);
end.
