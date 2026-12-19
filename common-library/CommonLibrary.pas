{ Standard streams and byte files for Pascal. }
unit CommonLibrary;

interface

type
    TFileBytes = array of Int64;

function ReadLine: UTF8String;
function ReadFileBytes(const Path: UTF8String): TFileBytes;
procedure WriteFileBytes(const Path: UTF8String; const Values: array of Int64);

procedure PrintLine(Text: AnsiString);
procedure WriteText(Text: AnsiString);
procedure WriteInteger(Integer: Int64);
procedure EndLine;

implementation

uses SysUtils;

function ReadLine: UTF8String;
var
    Octet: Byte;
    Used, Count: SizeInt;
begin
    ReadLine := '';
    Used := 0;
    repeat
        Count := FileRead(StdInputHandle, Octet, 1);
        if Count < 0 then Halt(1);
        if Count = 0 then Break;
        if Octet = 10 then
        begin
            if (Used > 0) and (ReadLine[Used] = #13) then Dec(Used);
            Break;
        end;
        if Used = Length(ReadLine) then SetLength(ReadLine, Used * 2 + 128);
        Inc(Used);
        ReadLine[Used] := AnsiChar(Octet);
    until False;
    SetLength(ReadLine, Used);
end;

function ReadFileBytes(const Path: UTF8String): TFileBytes;
var
    Stream: file of Byte;
    Octet: Byte;
    Index: SizeInt;
begin
    ReadFileBytes := nil;
    Assign(Stream, Path);
    Reset(Stream);
    SetLength(ReadFileBytes, FileSize(Stream));
    for Index := 0 to High(ReadFileBytes) do
    begin
        Read(Stream, Octet);
        ReadFileBytes[Index] := Octet;
    end;
    Close(Stream);
end;

procedure WriteFileBytes(const Path: UTF8String; const Values: array of Int64);
var
    Stream: file of Byte;
    Index: SizeInt;
begin
    for Index := 0 to High(Values) do
        if (Values[Index] < 0) or (Values[Index] > 255) then Halt(1);
    Assign(Stream, Path);
    Rewrite(Stream);
    for Index := 0 to High(Values) do Write(Stream, Byte(Values[Index]));
    Close(Stream);
end;

procedure PrintLine(Text: AnsiString);
begin
    WriteLn(Text);
end;

procedure WriteText(Text: AnsiString);
begin
    Write(Text);
end;

procedure WriteInteger(Integer: Int64);
begin
    Write(Integer);
end;

procedure EndLine;
begin
    WriteLn;
end;

end.
